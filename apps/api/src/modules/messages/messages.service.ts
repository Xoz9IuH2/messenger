import { Injectable } from '@nestjs/common';
import { Limits, type Message, type MessagePage } from '@messenger/shared';
import { randomUUID } from 'node:crypto';
import { RoomsService } from '../rooms/rooms.service.js';
import { UsersService } from '../users/users.service.js';
import { MessageIndex } from './message-index.service.js';

interface StoredMessage {
  id: string;
  roomId: string;
  authorId: string;
  text: string;
  createdAt: Date;
}

@Injectable()
export class MessagesService {
  private readonly messages: StoredMessage[] = [];

  constructor(
    private readonly rooms: RoomsService,
    private readonly users: UsersService,
    private readonly index: MessageIndex,
  ) {}

  create(input: { roomId: string; authorId: string; text: string }): Message {
    const stored: StoredMessage = {
      id: randomUUID(),
      roomId: input.roomId,
      authorId: input.authorId,
      text: input.text,
      createdAt: new Date(),
    };
    this.messages.push(stored);
    const shared = this.toShared(stored);
    this.index.set(shared);
    return shared;
  }

  findByRoom(
    roomId: string,
    requesterId: string,
    options: { limit?: number; before?: string } = {},
  ): MessagePage {
    this.rooms.getRoomForMember(roomId, requesterId);
    const limit = Math.min(options.limit ?? Limits.historyDefaultLimit, Limits.historyMaxLimit);
    const before = options.before ? new Date(options.before).getTime() : Number.POSITIVE_INFINITY;
    const rows = this.messages
      .filter((message) => message.roomId === roomId && message.createdAt.getTime() < before)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
    const hasMore = rows.length > limit;
    const page = (hasMore ? rows.slice(0, limit) : rows).reverse();
    return { messages: page.map((message) => this.toShared(message)), hasMore };
  }

  private toShared(message: StoredMessage): Message {
    return {
      id: message.id,
      roomId: message.roomId,
      authorId: message.authorId,
      authorUsername: this.users.findById(message.authorId)?.username ?? '',
      text: message.text,
      createdAt: message.createdAt.toISOString(),
    };
  }
}
