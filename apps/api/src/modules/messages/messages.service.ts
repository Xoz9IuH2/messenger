import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { MemberRole, type Message as SharedMessage, type MessagePage } from '@messenger/shared';
import { Repository } from 'typeorm';
import { RoomsService } from '../rooms/rooms.service.js';
import { Message } from './message.entity.js';

export interface CreateMessageInput {
  roomId: string;
  authorId: string;
  text: string;
}

@Injectable()
export class MessagesService {
  constructor(
    @InjectRepository(Message)
    private readonly messages: Repository<Message>,
    private readonly rooms: RoomsService,
  ) {}

  async create(input: CreateMessageInput): Promise<SharedMessage> {
    const message = this.messages.create({
      roomId: input.roomId,
      authorId: input.authorId,
      text: input.text,
    });
    const saved = await this.messages.save(message);
    // Подгружаем автора, чтобы в ответе был не только id, но и username.
    const withAuthor = await this.messages.findOne({
      where: { id: saved.id },
      relations: { author: true },
    });
    return toSharedMessage(withAuthor ?? saved);
  }

  /**
   * История чата. Сначала проверяем, что проситель — участник,
   * иначе история чужих переписок не отдаётся никогда.
   * Сообщения идут по возрастанию времени: сначала старые, потом новые.
   */
  async findByRoom(
    roomId: string,
    requesterId: string,
    options: { limit: number; before?: string },
  ): Promise<MessagePage> {
    await this.rooms.getRoomForMember(roomId, requesterId);

    // limit + 1, чтобы понять, есть ли ещё более старые сообщения.
    const query = this.messages
      .createQueryBuilder('message')
      .leftJoinAndSelect('message.author', 'author')
      .where('message.roomId = :roomId', { roomId })
      .orderBy('message.createdAt', 'DESC')
      .limit(options.limit + 1);

    if (options.before) {
      query.andWhere('message.createdAt < :before', { before: new Date(options.before) });
    }

    // find() сам убирает мягко удалённые сообщения (deletedAt IS NULL).
    const rows = await query.getMany();
    const hasMore = rows.length > options.limit;
    const page = hasMore ? rows.slice(0, options.limit) : rows;

    return { messages: page.reverse().map(toSharedMessage), hasMore };
  }

  /** Удаляет сообщение. Может автор или владелец чата. */
  async remove(messageId: string, roomId: string, actorId: string): Promise<void> {
    await this.rooms.assertMember(roomId, actorId);

    const message = await this.messages.findOneBy({ id: messageId });
    if (!message || message.roomId !== roomId) {
      throw new NotFoundException('Сообщение не найдено в этом чате');
    }

    if (message.authorId !== actorId) {
      const member = await this.rooms.assertMember(message.roomId, actorId);
      if (member.role !== MemberRole.Owner) {
        throw new ForbiddenException('Удалить сообщение может автор или владелец чата');
      }
    }

    // Порядок важен: сначала пишем, кто удалил, и только потом прячем строку.
    // Обратный порядок обновляет уже скрытую строку, и TypeORM такие
    // update'ы часто молча пропускает — deletedById остаётся пустым.
    await this.messages.update({ id: messageId }, { deletedById: actorId });
    await this.messages.softDelete({ id: messageId });
  }
}

function toSharedMessage(message: Message): SharedMessage {
  return {
    id: message.id,
    roomId: message.roomId,
    authorId: message.authorId,
    authorUsername: message.author?.username ?? '',
    text: message.text,
    createdAt: message.createdAt.toISOString(),
  };
}
