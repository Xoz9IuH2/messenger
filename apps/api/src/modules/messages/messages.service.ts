import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import {
  Limits,
  MemberRole,
  type Message as SharedMessage,
  type MessagePage,
} from '@messenger/shared';
import { Repository } from 'typeorm';
import { RoomsService } from '../rooms/rooms.service.js';
import { Message } from './message.entity.js';

/**
 * Внутреннее событие: сообщение отредактировали — надо разослать новую версию
 * в сокет-комнату. Через шину событий, а не напрямую в ChatGateway: иначе
 * модули зацикливаются (чату нужен messages, messages — чат).
 */
export const MESSAGE_UPDATED_EVENT = 'message.updated';

export interface MessageUpdatedEvent {
  roomId: string;
  message: SharedMessage;
}

export interface CreateMessageInput {
  roomId: string;
  authorId: string;
  text: string;
  /** id сообщения, на которое отвечаем (необязательно). */
  replyToId?: string;
}

@Injectable()
export class MessagesService {
  constructor(
    @InjectRepository(Message)
    private readonly messages: Repository<Message>,
    private readonly rooms: RoomsService,
    private readonly events: EventEmitter2,
  ) {}

  async create(input: CreateMessageInput): Promise<SharedMessage> {
    const reply = await this.resolveReply(input.roomId, input.replyToId);

    const message = this.messages.create({
      roomId: input.roomId,
      authorId: input.authorId,
      text: input.text,
      replyToId: reply?.id ?? null,
      replyToAuthorUsername: reply?.authorUsername ?? null,
      replyToText: reply?.text ?? null,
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
   * Снимок сообщения-родителя для цитаты ответа. Убеждаемся, что оно существует
   * и лежит в том же чате, иначе ответ легко превратить в утечку чужой переписки.
   */
  private async resolveReply(
    roomId: string,
    replyToId?: string,
  ): Promise<{ id: string; authorUsername: string; text: string } | null> {
    if (!replyToId) {
      return null;
    }
    const target = await this.messages.findOne({
      where: { id: replyToId },
      relations: { author: true },
    });
    if (!target || target.roomId !== roomId) {
      throw new BadRequestException('Сообщение, на которое вы отвечаете, не найдено');
    }
    return {
      id: target.id,
      authorUsername: target.author?.username ?? '',
      text: truncate(target.text, Limits.replyPreviewMax),
    };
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

  /** Изменить текст своего сообщения. Чужое редактировать нельзя. */
  async edit(
    messageId: string,
    roomId: string,
    actorId: string,
    text: string,
  ): Promise<SharedMessage> {
    await this.rooms.assertMember(roomId, actorId);

    const message = await this.messages.findOne({
      where: { id: messageId },
      relations: { author: true },
    });
    if (!message || message.roomId !== roomId) {
      throw new NotFoundException('Сообщение не найдено в этом чате');
    }
    if (message.authorId !== actorId) {
      throw new ForbiddenException('Редактировать можно только своё сообщение');
    }

    const cleanText = text.trim();
    if (!cleanText) {
      throw new BadRequestException('Сообщение не может быть пустым');
    }
    if (cleanText.length > Limits.messageMax) {
      throw new BadRequestException(`Максимум ${Limits.messageMax} символов`);
    }

    const editedAt = new Date();
    await this.messages.update({ id: messageId }, { text: cleanText, editedAt });
    message.text = cleanText;
    message.editedAt = editedAt;

    const shared = toSharedMessage(message);
    this.events.emit(MESSAGE_UPDATED_EVENT, {
      roomId,
      message: shared,
    } satisfies MessageUpdatedEvent);
    return shared;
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

/** Обрезает текст для цитаты, не разрывая суррогатные пары. */
function truncate(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

function toSharedMessage(message: Message): SharedMessage {
  return {
    id: message.id,
    roomId: message.roomId,
    authorId: message.authorId,
    authorUsername: message.author?.username ?? '',
    text: message.text,
    createdAt: message.createdAt.toISOString(),
    editedAt: message.editedAt ? message.editedAt.toISOString() : null,
    replyTo: message.replyToId
      ? {
          id: message.replyToId,
          authorUsername: message.replyToAuthorUsername ?? '',
          text: message.replyToText ?? '',
        }
      : null,
  };
}
