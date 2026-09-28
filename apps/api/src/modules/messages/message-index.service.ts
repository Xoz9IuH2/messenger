import { Injectable } from '@nestjs/common';
import type { Message } from '@messenger/shared';

@Injectable()
export class MessageIndex {
  private readonly last = new Map<string, Message>();

  set(message: Message) {
    this.last.set(message.roomId, message);
  }

  get(roomId: string): Message | null {
    return this.last.get(roomId) ?? null;
  }
}
