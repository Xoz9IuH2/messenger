import { Logger } from '@nestjs/common';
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
  type AuthUser,
  type SendMessagePayload,
  type WsError,
} from '@messenger/shared';
import { Server, Socket } from 'socket.io';
import { MessagesService } from '../messages/messages.service.js';
import { RoomsService } from '../rooms/rooms.service.js';

@WebSocketGateway({ cors: { origin: '*' } })
export class ChatGateway implements OnGatewayConnection, OnGatewayDisconnect {
  private readonly logger = new Logger(ChatGateway.name);

  constructor(
    private readonly jwt: JwtService,
    private readonly roomsService: RoomsService,
    private readonly messagesService: MessagesService,
  ) {}

  @WebSocketServer()
  server!: Server;

  afterInit(server: Server): void {
    server.use(async (socket, next) => {
      const token = socket.handshake.auth?.token;
      if (typeof token !== 'string' || !token) {
        return next(new Error('unauthorized: нужен токен'));
      }
      try {
        const payload = await this.jwt.verifyAsync<{ sub: string; username: string }>(token);
        socket.data.user = { id: payload.sub, username: payload.username } satisfies AuthUser;
        next();
      } catch {
        next(new Error('unauthorized: токен невалиден или истёк'));
      }
    });
  }

  handleConnection(client: Socket): void {
    const user = client.data.user as AuthUser | undefined;
    if (user) this.logger.log(`Подключился ${user.username} (${client.id})`);
  }

  handleDisconnect(client: Socket): void {
    this.logger.log(`Отключился ${client.id}`);
  }

  @SubscribeMessage(WsEvents.RoomJoin)
  handleJoinRoom(@MessageBody() body: unknown, @ConnectedSocket() client: Socket): void {
    const user = client.data.user as AuthUser | undefined;
    const roomId = readRoomId(body);
    if (!user || !roomId) {
      this.fail(client, 'invalid', 'Ожидается roomId');
      return;
    }
    if (!this.roomsService.isMember(roomId, user.id)) {
      this.fail(client, 'forbidden', 'Ты не участник этого чата');
      return;
    }
    void client.join(roomId);
  }

  @SubscribeMessage(WsEvents.RoomLeave)
  handleLeaveRoom(@MessageBody() body: unknown, @ConnectedSocket() client: Socket): void {
    const roomId = readRoomId(body);
    if (roomId) void client.leave(roomId);
  }

  @SubscribeMessage(WsEvents.MessageSend)
  handleMessage(@MessageBody() body: unknown, @ConnectedSocket() client: Socket): void {
    const user = client.data.user as AuthUser | undefined;
    if (!user) return;
    const { roomId, text } = readMessage(body);
    const cleanText = text.trim();
    if (!roomId) {
      this.fail(client, 'invalid', 'Ожидается roomId');
      return;
    }
    if (!cleanText) {
      this.fail(client, 'invalid', 'Сообщение не может быть пустым');
      return;
    }
    if (cleanText.length > Limits.messageMax) {
      this.fail(client, 'invalid', `Максимум ${Limits.messageMax} символов`);
      return;
    }
    if (!this.roomsService.isMember(roomId, user.id)) {
      this.fail(client, 'forbidden', 'Ты не участник этого чата');
      return;
    }
    const saved = this.messagesService.create({
      roomId,
      authorId: user.id,
      text: cleanText,
    });
    this.server.to(roomId).emit(WsEvents.MessageNew, saved);
  }

  private fail(client: Socket, code: WsError['code'], message: string): void {
    client.emit(WsEvents.Error, { code, message } satisfies WsError);
  }
}

function readRoomId(body: unknown): string | null {
  if (typeof body === 'string') return body;
  if (body && typeof body === 'object' && 'roomId' in body) {
    const { roomId } = body as { roomId?: unknown };
    return typeof roomId === 'string' ? roomId : null;
  }
  return null;
}

function readMessage(body: unknown): { roomId: string | null; text: string } {
  if (!body || typeof body !== 'object') return { roomId: null, text: '' };
  const { roomId, text } = body as Partial<SendMessagePayload>;
  return {
    roomId: typeof roomId === 'string' ? roomId : null,
    text: typeof text === 'string' ? text : '',
  };
}
