import { Logger, BadRequestException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  OnGatewayDisconnect,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import {
  Limits,
  WsEvents,
  messagePreviewText,
  type AuthUser,
  type RoomDeletedPayload,
  type RoomUpdatedPayload,
  type SendMessagePayload,
  type TypingPayload,
  type WsError,
} from '@messenger/shared';
import { Server, Socket } from 'socket.io';
import { OnEvent } from '@nestjs/event-emitter';
import {
  SESSIONS_REVOKED_EVENT,
  type SessionsRevokedEvent,
} from '../../common/events.js';
import {
  MESSAGE_DELETED_EVENT,
  MESSAGE_NEW_EVENT,
  MESSAGE_UPDATED_EVENT,
  MessagesService,
  type MessageDeletedEvent,
  type MessageNewEvent,
  type MessageUpdatedEvent,
} from '../messages/messages.service.js';
import {
  ROOM_DELETED_EVENT,
  ROOM_UPDATED_EVENT,
  RoomsService,
  type RoomDeletedEvent,
  type RoomUpdatedEvent,
} from '../rooms/rooms.service.js';
import { ROOM_READ_EVENT, type RoomReadEvent } from '../rooms/rooms.controller.js';
import { UsersService } from '../users/users.service.js';
import { PushSenderService } from '../push/push-sender.service.js';
import { PresenceService } from './presence.service.js';

/**
 * WebSocket-шлюз чата.
 *
 * Правила:
 * - без валидного JWT рукопожатие не проходит: клиент вообще не подключается;
 * - authorId берётся только из токена, клиент его не подставляет;
 * - писать и подписываться можно только в чатах, где ты участник;
 * - новое сообщение сначала сохраняется в БД и только потом рассылается;
 * - presence считается по сокетам: несколько устройств — один онлайн.
 */
@WebSocketGateway({ cors: { origin: '*' } })
export class ChatGateway implements OnGatewayConnection, OnGatewayDisconnect {
  private readonly logger = new Logger(ChatGateway.name);

  constructor(
    private readonly jwt: JwtService,
    private readonly roomsService: RoomsService,
    private readonly messagesService: MessagesService,
    private readonly presence: PresenceService,
    private readonly users: UsersService,
    private readonly push: PushSenderService,
  ) {}

  @WebSocketServer()
  server!: Server;

  /**
   * Проверка токена до рукопожатия: соединение без валидного JWT не доходит
   * до handleConnection, клиент получает connect_error, а не connect.
   */
  afterInit(server: Server): void {
    this.presence.attach(server);
    server.use(async (socket, next) => {
      const token = readToken(socket);
      if (!token) {
        return next(new Error('unauthorized: нужен токен'));
      }
      try {
        const payload = await this.jwt.verifyAsync<{
          sub: string;
          username: string;
          tokenVersion?: number;
        }>(token);
        // Та же проверка, что в JwtAuthGuard: после сброса пароля старые
        // сокет-токены не должны подключаться. Токены без поля (выданы до
        // выкатки) считаем версией 0.
        const user = await this.users.findById(payload.sub);
        if (!user || (payload.tokenVersion ?? 0) !== user.tokenVersion) {
          return next(new Error('unauthorized: сессия устарела, войдите заново'));
        }
        socket.data.user = { id: user.id, username: user.username } satisfies AuthUser;
        next();
      } catch {
        next(new Error('unauthorized: токен невалиден или истёк'));
      }
    });
  }

  async handleConnection(client: Socket): Promise<void> {
    const user = readUser(client);
    if (!user) {
      // Сюда не дойдём: middleware выше уже отсекает всё без токена.
      return;
    }
    // Личная комната: по ней после сброса пароля закрываются все сокеты
    // пользователя, включая те, что ещё не вошли ни в один чат.
    await client.join(userRoom(user.id));
    this.logger.log(`Подключился ${user.username} (${client.id})`);
  }

  handleDisconnect(client: Socket): void {
    const user = readUser(client);
    if (user) {
      // Presence сам разберётся с grace-периодом и разошлёт offline.
      this.presence.disconnect(client, user);
    }
    this.logger.log(`Отключился ${client.id}`);
  }

  @SubscribeMessage(WsEvents.RoomJoin)
  async handleJoinRoom(
    @MessageBody() body: unknown,
    @ConnectedSocket() client: Socket,
  ): Promise<void> {
    const user = readUser(client);
    if (!user) {
      return;
    }

    const roomId = readRoomId(body);
    if (!roomId) {
      return this.fail(client, 'invalid', 'Ожидается roomId');
    }

    if (!(await this.roomsService.isMember(roomId, user.id))) {
      return this.fail(client, 'forbidden', 'Ты не участник этого чата');
    }

    await client.join(roomId);
    this.presence.join(client, user, roomId);
  }

  @SubscribeMessage(WsEvents.RoomLeave)
  async handleLeaveRoom(
    @MessageBody() body: unknown,
    @ConnectedSocket() client: Socket,
  ): Promise<void> {
    const roomId = readRoomId(body);
    if (!roomId) {
      return;
    }
    await client.leave(roomId);
    const user = readUser(client);
    if (user) {
      this.presence.leave(client, user, roomId);
    }
  }

  @SubscribeMessage(WsEvents.Typing)
  async handleTyping(
    @MessageBody() body: unknown,
    @ConnectedSocket() client: Socket,
  ): Promise<void> {
    const user = readUser(client);
    if (!user) return;
    const { roomId, isTyping } = readTyping(body);
    if (!roomId) return;
    const isMember = await this.roomsService.isMember(roomId, user.id);
    if (!isMember) return;
    const payload: TypingPayload = { roomId, userId: user.id, username: user.username, isTyping };
    client.to(roomId).emit(WsEvents.Typing, payload);
  }

  @SubscribeMessage(WsEvents.MessageSend)
  async handleMessage(
    @MessageBody() body: unknown,
    @ConnectedSocket() client: Socket,
  ): Promise<void> {
    const user = readUser(client);
    if (!user) {
      return;
    }

    const { roomId, text, replyToId, attachmentId, stickerId } = readMessage(body);
    if (!roomId) {
      return this.fail(client, 'invalid', 'Ожидается roomId');
    }

    const cleanText = text.trim();
    if (!cleanText && !attachmentId && !stickerId) {
      return this.fail(client, 'invalid', 'Сообщение не может быть пустым');
    }
    if (cleanText.length > Limits.messageMax) {
      return this.fail(client, 'invalid', `Максимум ${Limits.messageMax} символов`);
    }

    if (!(await this.roomsService.isMember(roomId, user.id))) {
      return this.fail(client, 'forbidden', 'Ты не участник этого чата');
    }

    let created;
    try {
      // Рассылку делает MessagesService событием MESSAGE_NEW_EVENT: так и сокет,
      // и HTTP-пересылка доходят до получателей одинаково.
      created = await this.messagesService.create({
        roomId,
        authorId: user.id,
        text: cleanText,
        replyToId,
        attachmentId,
        stickerId,
      });
    } catch (error) {
      if (error instanceof BadRequestException) {
        return this.fail(client, 'invalid', error.message);
      }
      // Снимок ответа не найден, чужое вложение или чужой чат — не сохраняем.
      return this.fail(client, 'invalid', 'Не удалось отправить сообщение');
    }

    // Пуш — в фоне: ошибка доставки не должна ломать само сообщение.
    // Для сообщения без текста (фото, стикер, голосовое) показываем подпись.
    const preview = cleanText || messagePreviewText(created) || 'Новое сообщение';
    void this.notifyOfflineMembers(roomId, user, preview);
  }

  /**
   * Пушим только тем, кто не автор и не смотрит этот чат прямо сейчас.
   * При отсутствии ключей Firebase sendToUser вернёт skipped — тихо.
   */
  private async notifyOfflineMembers(
    roomId: string,
    author: AuthUser,
    text: string,
  ): Promise<void> {
    try {
      const online = new Set(
        this.presence.snapshot(roomId).map((entry) => entry.userId),
      );
      const members = await this.roomsService.listMembers(roomId, author.id);
      for (const member of members) {
        if (member.userId === author.id || online.has(member.userId)) {
          continue;
        }
        // В чате с выключенными уведомлениями push не шлём.
        if (member.muted) {
          continue;
        }
        try {
          const result = await this.push.sendToUser(member.userId, {
            title: author.username,
            body: text,
            data: { roomId },
          });
          if (result.sent > 0) {
            this.logger.log(
              `Push: ${result.sent} устройств(а) ${member.username}, чат ${roomId}`,
            );
          }
        } catch (error) {
          this.logger.warn(
            `Push не ушёл ${member.username}: ${error instanceof Error ? error.message : String(error)}`,
          );
        }
      }
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      this.logger.warn(
        `Push: не удалось получить участников чата ${roomId}: ${reason}`,
      );
    }
  }

  private fail(client: Socket, code: WsError['code'], message: string): void {
    client.emit(WsEvents.Error, { code, message } satisfies WsError);
  }

  /**
   * Комнату удалили через REST: шлём room:deleted всем, кто сидел
   * в сокет-комнате. Второй участник лички чистит список без перезагрузки.
   */
  @OnEvent(ROOM_DELETED_EVENT)
  handleRoomDeleted(event: RoomDeletedEvent): void {
    // Сначала забываем присутствие, потом шлём room:deleted: иначе таймер
    // offline может выстрелить уже после удаления комнаты.
    this.presence.forgetRoom(event.roomId);
    const payload = { roomId: event.roomId } satisfies RoomDeletedPayload;
    this.server.to(event.roomId).emit(WsEvents.RoomDeleted, payload);
    this.logger.log(`Комната удалена: ${event.roomId}`);
  }

  /**
   * Состав или название чата изменились. Шлём в личную комнату каждого
   * затронутого пользователя: добавленный участник ещё не в сокет-комнате
   * чата, поэтому по roomId его не достать. Клиент по этому сигналу перечитает
   * `/rooms` и войдёт в новую комнату.
   */
  @OnEvent(ROOM_UPDATED_EVENT)
  handleRoomUpdated(event: RoomUpdatedEvent): void {
    const payload = { roomId: event.roomId } satisfies RoomUpdatedPayload;
    for (const userId of event.userIds) {
      this.server.to(userRoom(userId)).emit(WsEvents.RoomUpdated, payload);
    }
    this.logger.log(
      `Комната обновилась: ${event.roomId} -> ${event.userIds.length} чел.`,
    );
  }

  @OnEvent(ROOM_READ_EVENT)
  handleRoomRead(event: RoomReadEvent): void {
    this.server.to(event.roomId).emit(WsEvents.MessageStatus, {
      roomId: event.roomId,
      messageIds: event.messageIds,
      readAt: event.readAt,
      deliveredAt: event.readAt,
    });
  }

  /**
   * Сообщение отредактировали через REST: рассылаем новую версию всем, кто
   * сидит в сокет-комнате чата, чтобы текст и метка «изменено» обновились без
   * перезагрузки.
   */
  @OnEvent(MESSAGE_UPDATED_EVENT)
  handleMessageUpdated(event: MessageUpdatedEvent): void {
    this.server.to(event.roomId).emit(WsEvents.MessageUpdated, event.message);
  }

  /**
   * Новое сообщение (из сокета или пересылка по HTTP): рассылаем всем в комнате,
   * включая отправителя — id и время приходят с сервера.
   */
  @OnEvent(MESSAGE_NEW_EVENT)
  handleMessageNew(event: MessageNewEvent): void {
    this.server.to(event.roomId).emit(WsEvents.MessageNew, event.message);
  }

  /** Сообщение удалили у всех — убираем его из лент у всех участников. */
  @OnEvent(MESSAGE_DELETED_EVENT)
  handleMessageDeleted(event: MessageDeletedEvent): void {
    this.server.to(event.roomId).emit(WsEvents.MessageDeleted, {
      roomId: event.roomId,
      messageId: event.messageId,
    });
  }

  /**
   * Пароль сброшен: закрываем все сокеты пользователя. HTTP-запросы уже
   * отсекаются по tokenVersion, а открытый сокет без этого продолжал бы
   * получать сообщения. handleDisconnect сам снимет presence и разошлёт offline.
   */
  @OnEvent(SESSIONS_REVOKED_EVENT)
  handleSessionsRevoked(event: SessionsRevokedEvent): void {
    this.server?.in(userRoom(event.userId)).disconnectSockets(true);
    this.logger.log(`Сессии отозваны, сокеты закрыты: ${event.userId}`);
  }
}

/** Личная комната пользователя: нужна для принудительного отключения сокетов. */
function userRoom(userId: string): string {
  return `user:${userId}`;
}

function readToken(socket: Socket): string | null {
  const token = socket.handshake.auth?.token;
  return typeof token === 'string' && token.length > 0 ? token : null;
}

function readUser(client: Socket): AuthUser | null {
  return (client.data.user as AuthUser | undefined) ?? null;
}

function readRoomId(body: unknown): string | null {
  if (typeof body === 'string') {
    return body;
  }
  if (body && typeof body === 'object' && 'roomId' in body) {
    const { roomId } = body as { roomId?: unknown };
    return typeof roomId === 'string' ? roomId : null;
  }
  return null;
}

function readMessage(body: unknown): {
  roomId: string | null;
  text: string;
  replyToId?: string;
  attachmentId?: string;
  stickerId?: string;
} {
  if (!body || typeof body !== 'object') {
    return { roomId: null, text: '' };
  }
  const { roomId, text, replyToId, attachmentId, stickerId } =
    body as Partial<SendMessagePayload>;
  return {
    roomId: typeof roomId === 'string' ? roomId : null,
    text: typeof text === 'string' ? text : '',
    replyToId: typeof replyToId === 'string' && replyToId ? replyToId : undefined,
    attachmentId:
      typeof attachmentId === 'string' && attachmentId ? attachmentId : undefined,
    stickerId: typeof stickerId === 'string' && stickerId ? stickerId : undefined,
  };
}


function readTyping(body: unknown): { roomId: string | null; isTyping: boolean } {
  if (!body || typeof body !== 'object') return { roomId: null, isTyping: false };
  const payload = body as Record<string, unknown>;
  const roomId = typeof payload.roomId === 'string' ? payload.roomId : null;
  const isTyping = payload.isTyping === true;
  return { roomId, isTyping };
}
