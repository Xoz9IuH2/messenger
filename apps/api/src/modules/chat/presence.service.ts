import { Injectable, Logger } from '@nestjs/common';
import {
  PresenceStatus,
  WsEvents,
  type AuthUser,
  type ChatPresencePayload,
} from '@messenger/shared';
import type { Server, Socket } from 'socket.io';

/**
 * Пауза перед offline. Телефон моргнул сетью, вкладка перезагрузилась —
 * клиент успевает переподключиться, и остальные не видят мигание статуса.
 */
export const PRESENCE_OFFLINE_GRACE_MS = 3_000;

interface RoomPresence {
  /** Все сокеты этого пользователя в комнате: телефон + планшет + вкладки. */
  sockets: Set<string>;
  /** Время, когда пользователь стал онлайн в комнате. */
  onlineSince: Date;
  /** Отложенный offline: отменяется, если кто-то переподключился. */
  offlineTimer: NodeJS.Timeout | null;
}

interface UserPresence {
  username: string;
  rooms: Map<string, RoomPresence>;
}

/**
 * Присутствие в чатах — in-memory, без БД.
 *
 * Алгоритм:
 * 1. `room:join` добавляет сокет в комнату и в карту присутствия. Первый
 *    сокет пользователя в комнате — broadcast `presence:update` (online).
 *    Уже подключённому клиенту сразу уходит snapshot всех онлайн-участников.
 * 2. Несколько сокетов одного пользователя считаются одним присутствием:
 *    online, пока в комнате есть хотя бы один его сокет.
 * 3. `room:leave`/`disconnect` убирают сокет. Когда ушёл последний, offline
 *    откладывается на PRESENCE_OFFLINE_GRACE_MS; переподключение отменяет таймер.
 * 4. Событие уходит только в сокет-комнату, а вход в неё проверен по
 *    членству в RoomsService. Значит, чужие чаты присутствие не видят.
 * 5. Удаление комнаты (`room:deleted`) очищает её состояние и таймеры.
 */
@Injectable()
export class PresenceService {
  private readonly logger = new Logger(PresenceService.name);
  private server: Server | null = null;
  private readonly users = new Map<string, UserPresence>();

  /** Вызывается из ChatGateway.afterInit, когда Socket.IO-сервер готов. */
  attach(server: Server): void {
    this.server = server;
  }

  join(client: Socket, user: AuthUser, roomId: string): void {
    const entry = this.entryFor(user);
    let room = entry.rooms.get(roomId);
    if (!room) {
      room = { sockets: new Set(), onlineSince: new Date(), offlineTimer: null };
      entry.rooms.set(roomId, room);
    }

    const wasOnline = room.sockets.size > 0;
    if (room.offlineTimer) {
      clearTimeout(room.offlineTimer);
      room.offlineTimer = null;
    }
    room.sockets.add(client.id);

    if (!wasOnline) {
      room.onlineSince = new Date();
      this.broadcast(roomId, user, PresenceStatus.Online, room.onlineSince);
    }

    // Только этому сокету: кто уже онлайн. Клиенту не нужен REST-запрос,
    // чтобы нарисовать точки у участников.
    for (const payload of this.snapshot(roomId)) {
      client.emit(WsEvents.Presence, payload);
    }
  }

  leave(client: Socket, user: AuthUser, roomId: string): void {
    const entry = this.users.get(user.id);
    const room = entry?.rooms.get(roomId);
    if (!room || !room.sockets.delete(client.id)) {
      return;
    }
    if (room.sockets.size > 0) {
      return;
    }

    room.offlineTimer = setTimeout(
      () => this.flushOffline(user, roomId),
      PRESENCE_OFFLINE_GRACE_MS,
    );
    // Таймер не должен держать процесс живым при graceful shutdown.
    room.offlineTimer.unref?.();
  }

  /** Сокет закрылся: убираем его из всех комнат, где он был. */
  disconnect(client: Socket, user: AuthUser): void {
    const entry = this.users.get(user.id);
    if (!entry) {
      return;
    }
    for (const roomId of [...entry.rooms.keys()]) {
      this.leave(client, user, roomId);
    }
  }

  /** Комнату удалили — присутствие в ней больше никому не нужно. */
  forgetRoom(roomId: string): void {
    for (const [userId, entry] of this.users) {
      const room = entry.rooms.get(roomId);
      if (room?.offlineTimer) {
        clearTimeout(room.offlineTimer);
      }
      entry.rooms.delete(roomId);
      if (entry.rooms.size === 0) {
        this.users.delete(userId);
      }
    }
  }

  /** Кто сейчас онлайн в комнате. Для нового участника и для отладки. */
  snapshot(roomId: string): ChatPresencePayload[] {
    const result: ChatPresencePayload[] = [];
    for (const [userId, entry] of this.users) {
      const room = entry.rooms.get(roomId);
      if (!room || room.sockets.size === 0) {
        continue;
      }
      result.push({
        roomId,
        userId,
        username: entry.username,
        status: PresenceStatus.Online,
        changedAt: room.onlineSince.toISOString(),
      });
    }
    return result;
  }

  private flushOffline(user: AuthUser, roomId: string): void {
    const entry = this.users.get(user.id);
    const room = entry?.rooms.get(roomId);
    // Пока таймер тикал, пользователь мог вернуться.
    if (!entry || !room || room.sockets.size > 0) {
      return;
    }

    entry.rooms.delete(roomId);
    if (entry.rooms.size === 0) {
      this.users.delete(user.id);
    }
    this.broadcast(roomId, user, PresenceStatus.Offline, new Date());
    this.logger.log(`offline: ${user.username} в ${roomId}`);
  }

  private broadcast(
    roomId: string,
    user: AuthUser,
    status: ChatPresencePayload['status'],
    changedAt: Date,
  ): void {
    const payload: ChatPresencePayload = {
      roomId,
      userId: user.id,
      username: user.username,
      status,
      changedAt: changedAt.toISOString(),
    };
    this.server?.to(roomId).emit(WsEvents.Presence, payload);
  }

  private entryFor(user: AuthUser): UserPresence {
    let entry = this.users.get(user.id);
    if (!entry) {
      entry = { username: user.username, rooms: new Map() };
      this.users.set(user.id, entry);
    } else {
      entry.username = user.username;
    }
    return entry;
  }
}
