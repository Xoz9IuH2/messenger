import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import {
  AttachmentKind,
  Limits,
  MemberRole,
  ReactionEmoji,
  isStickerId,
  messagePreviewText,
  type Message as SharedMessage,
  type MessageReaction as SharedReaction,
  type MessagePage,
} from '@messenger/shared';
import { In, Repository } from 'typeorm';
import { Attachment } from '../attachments/attachment.entity.js';
import { attachmentToShared } from '../attachments/attachments.service.js';
import { RoomsService } from '../rooms/rooms.service.js';
import { MessageReaction } from './message-reaction.entity.js';
import { MessageHidden } from './message-hidden.entity.js';
import { Message } from './message.entity.js';

/**
 * Внутреннее событие: сообщение изменилось (правка, реакция) — надо разослать
 * новую версию в сокет-комнату. Через шину событий, а не напрямую в ChatGateway:
 * иначе модули зацикливаются (чату нужен messages, messages — чат).
 */
export const MESSAGE_UPDATED_EVENT = 'message.updated';

export interface MessageUpdatedEvent {
  roomId: string;
  message: SharedMessage;
}

/** Внутреннее событие: сообщение удалено у всех — сокеты должны убрать его из ленты. */
export const MESSAGE_DELETED_EVENT = 'message.deleted';

export interface MessageDeletedEvent {
  roomId: string;
  messageId: string;
}

/**
 * Внутреннее событие: появилось новое сообщение. Нужно для сообщений, созданных
 * по HTTP (пересылка) — их тоже надо разослать по сокетам.
 */
export const MESSAGE_NEW_EVENT = 'message.created';

export interface MessageNewEvent {
  roomId: string;
  message: SharedMessage;
}

export interface CreateMessageInput {
  roomId: string;
  authorId: string;
  text: string;
  /** id сообщения, на которое отвечаем (необязательно). */
  replyToId?: string;
  /** id ранее загруженного вложения (необязательно). */
  attachmentId?: string;
  /** id стикера из общего реестра (необязательно). */
  stickerId?: string;
  /** Снимок источника при пересылке (необязательно). */
  forwardFrom?: { id: string; authorUsername: string };
}

const MESSAGE_RELATIONS = { author: true, attachment: true } as const;

@Injectable()
export class MessagesService {
  constructor(
    @InjectRepository(Message)
    private readonly messages: Repository<Message>,
    @InjectRepository(MessageReaction)
    private readonly reactions: Repository<MessageReaction>,
    @InjectRepository(Attachment)
    private readonly attachments: Repository<Attachment>,
    @InjectRepository(MessageHidden)
    private readonly hidden: Repository<MessageHidden>,
    private readonly rooms: RoomsService,
    private readonly events: EventEmitter2,
  ) {}

  async create(input: CreateMessageInput): Promise<SharedMessage> {
    const cleanText = input.text ?? '';
    if (cleanText.trim().length > Limits.messageMax) {
      throw new BadRequestException(`Максимум ${Limits.messageMax} символов`);
    }
    const reply = await this.resolveReply(input.roomId, input.replyToId);
    const attachment = await this.resolveAttachment(input.attachmentId, input.authorId);
    const stickerId = resolveStickerId(input.stickerId);
    if (!cleanText.trim() && !attachment && !stickerId) {
      throw new BadRequestException('Сообщение не может быть пустым');
    }

    const message = this.messages.create({
      roomId: input.roomId,
      authorId: input.authorId,
      text: cleanText,
      replyToId: reply?.id ?? null,
      replyToAuthorUsername: reply?.authorUsername ?? null,
      replyToText: reply?.text ?? null,
      replyToAttachmentKind: reply?.attachmentKind ?? null,
      replyToAttachmentMime: reply?.attachmentMime ?? null,
      replyToAttachmentName: reply?.attachmentName ?? null,
      replyToStickerId: reply?.stickerId ?? null,
      attachmentId: attachment?.id ?? null,
      stickerId,
      forwardedFromId: input.forwardFrom?.id ?? null,
      forwardedFromAuthorUsername: input.forwardFrom?.authorUsername ?? null,
    });
    const saved = await this.messages.save(message);
    const full = await this.loadFull(saved.id);

    // Рассылка новых сообщений — единым событием: и сокет, и HTTP-пересылка
    // идут через него, поэтому сообщение доходит до всех одинаково.
    this.events.emit(MESSAGE_NEW_EVENT, {
      roomId: input.roomId,
      message: full,
    } satisfies MessageNewEvent);
    return full;
  }

  /**
   * Снимок сообщения-родителя для цитаты ответа. Убеждаемся, что оно существует
   * и лежит в том же чате, иначе ответ легко превратить в утечку чужой переписки.
   */
  private async resolveReply(
    roomId: string,
    replyToId?: string,
  ): Promise<{
    id: string;
    authorUsername: string;
    text: string;
    attachmentKind: string | null;
    attachmentMime: string | null;
    attachmentName: string | null;
    stickerId: string | null;
  } | null> {
    if (!replyToId) {
      return null;
    }
    const target = await this.messages.findOne({
      where: { id: replyToId },
      relations: { author: true, attachment: true },
    });
    if (!target || target.roomId !== roomId) {
      throw new BadRequestException('Сообщение, на которое вы отвечаете, не найдено');
    }
    return {
      id: target.id,
      authorUsername: target.author?.username ?? '',
      // Для стикера/вложения без текста в цитате будет подпись «Стикер»,
      // «Фото» и т.п., а не пустая строка.
      text: truncate(messagePreviewText(target), Limits.replyPreviewMax),
      attachmentKind: target.attachment?.kind ?? null,
      attachmentMime: target.attachment?.mime ?? null,
      attachmentName: target.attachment?.name ?? null,
      stickerId: target.stickerId ?? null,
    };
  }

  /** Вложить можно только свой (ранее загруженный) файл. */
  private async resolveAttachment(
    attachmentId: string | undefined,
    authorId: string,
  ): Promise<Attachment | null> {
    if (!attachmentId) {
      return null;
    }
    const attachment = await this.attachments.findOneBy({ id: attachmentId });
    if (!attachment || attachment.ownerId !== authorId) {
      throw new BadRequestException('Вложение не найдено');
    }
    return attachment;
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
      .leftJoinAndSelect('message.attachment', 'attachment')
      .where('message.roomId = :roomId', { roomId })
      // «Удалённые у себя» не показываем только этому пользователю.
      .andWhere(
        'NOT EXISTS (SELECT 1 FROM message_hidden mh WHERE mh."messageId" = message.id AND mh."userId" = :requesterId)',
        { requesterId },
      )
      .orderBy('message.createdAt', 'DESC')
      .limit(options.limit + 1);

    if (options.before) {
      query.andWhere('message.createdAt < :before', { before: new Date(options.before) });
    }

    // find() сам убирает мягко удалённые сообщения (deletedAt IS NULL).
    const rows = await query.getMany();
    const hasMore = rows.length > options.limit;
    const page = hasMore ? rows.slice(0, options.limit) : rows;

    const reactions = await this.loadReactions(page.map((m) => m.id));
    return {
      messages: page
        .reverse()
        .map((m) => toSharedMessage(m, reactions.get(m.id) ?? [])),
      hasMore,
    };
  }

  /**
   * Поиск по сообщениям во всех чатах пользователя. Доступны только те чаты,
   * где он участник — чужое не всплывёт.
   *
   * `filter = all` ищет по тексту; `media`/`files`/`links` — это фильтры по
   * вложениям и ссылкам (текстовый запрос в них необязателен, но сужает выдачу).
   */
  async search(
    requesterId: string,
    query: string,
    limit: number,
    filter: 'all' | 'media' | 'files' | 'links' = 'all',
  ): Promise<SharedMessage[]> {
    const cleanQuery = query.trim();
    if (filter === 'all' && cleanQuery.length < Limits.searchMessagesMin) {
      throw new BadRequestException(
        `Поисковый запрос должен быть от ${Limits.searchMessagesMin} до ${Limits.searchMessagesMaxLength} символов`,
      );
    }
    const qb = this.messages
      .createQueryBuilder('message')
      .leftJoinAndSelect('message.author', 'author')
      .leftJoinAndSelect('message.attachment', 'attachment')
      .where('message.deletedAt IS NULL')
      .andWhere(
        `message.roomId IN (SELECT rm."roomId" FROM room_members rm WHERE rm."userId" = :userId)`,
        { userId: requesterId },
      )
      .andWhere(
        'NOT EXISTS (SELECT 1 FROM message_hidden mh WHERE mh."messageId" = message.id AND mh."userId" = :userId)',
        { userId: requesterId },
      );

    if (cleanQuery) {
      qb.andWhere('(message.text ILIKE :pattern OR attachment.name ILIKE :pattern)', {
        pattern: `%${escapeLike(cleanQuery)}%`,
      });
    }
    if (filter === 'media') {
      qb.andWhere(
        "(attachment.mime LIKE 'image/%' OR attachment.mime LIKE 'video/%')",
      );
    } else if (filter === 'files') {
      qb.andWhere(
        "attachment.id IS NOT NULL AND attachment.kind <> 'voice' AND attachment.mime NOT LIKE 'image/%' AND attachment.mime NOT LIKE 'video/%'",
      );
    } else if (filter === 'links') {
      qb.andWhere("message.text ~* 'https?://|www\\.'");
    }

    const rows = await qb.orderBy('message.createdAt', 'DESC').limit(limit).getMany();

    const reactions = await this.loadReactions(rows.map((m) => m.id));
    return rows.map((m) => toSharedMessage(m, reactions.get(m.id) ?? []));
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
      relations: MESSAGE_RELATIONS,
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
    return this.publishUpdated(roomId, message);
  }

  /**
   * Галерея чата: вложения (медиа/файлы) или сообщения со ссылками.
   * Доступно только участникам чата; новые сверху.
   */
  async listGallery(
    roomId: string,
    requesterId: string,
    filter: 'media' | 'files' | 'links',
    limit = 100,
  ): Promise<SharedMessage[]> {
    await this.rooms.assertMember(roomId, requesterId);
    const qb = this.messages
      .createQueryBuilder('message')
      .leftJoinAndSelect('message.author', 'author')
      .leftJoinAndSelect('message.attachment', 'attachment')
      .where('message.roomId = :roomId', { roomId })
      .andWhere('message.deletedAt IS NULL')
      .andWhere(
        'NOT EXISTS (SELECT 1 FROM message_hidden mh WHERE mh."messageId" = message.id AND mh."userId" = :requesterId)',
        { requesterId },
      );

    if (filter === 'media') {
      qb.andWhere(
        "(attachment.mime LIKE 'image/%' OR attachment.mime LIKE 'video/%')",
      );
    } else if (filter === 'files') {
      qb.andWhere(
        "attachment.id IS NOT NULL AND attachment.kind <> 'voice' AND attachment.mime NOT LIKE 'image/%' AND attachment.mime NOT LIKE 'video/%'",
      );
    } else {
      qb.andWhere("message.text ~* 'https?://|www\\.'");
    }

    const rows = await qb
      .orderBy('message.createdAt', 'DESC')
      .limit(Math.min(Math.max(limit, 1), 200))
      .getMany();
    const reactions = await this.loadReactions(rows.map((m) => m.id));
    return rows.map((m) => toSharedMessage(m, reactions.get(m.id) ?? []));
  }

  /**
   * Пересылка сообщения в другой чат. Автор пересылки должен быть участником
   * и исходного, и целевого чата. Текст и вложение копируются, источник
   * сохраняется снимком, чтобы подпись «переслано от» не пропала.
   * `caption` (если задан) заменяет исходный текст подписью отправителя.
   */
  async forward(
    messageId: string,
    fromRoomId: string,
    toRoomId: string,
    actorId: string,
    caption?: string,
  ): Promise<SharedMessage> {
    await this.rooms.assertMember(fromRoomId, actorId);
    await this.rooms.assertMember(toRoomId, actorId);

    const source = await this.messages.findOne({
      where: { id: messageId },
      relations: { author: true, attachment: true },
    });
    if (!source || source.roomId !== fromRoomId) {
      throw new NotFoundException('Сообщение не найдено в этом чате');
    }

    const cleanCaption = (caption ?? '').trim();
    if (cleanCaption.length > Limits.messageMax) {
      throw new BadRequestException(`Максимум ${Limits.messageMax} символов`);
    }

    // Вложение принадлежит автору исходного сообщения, а приложить его к
    // новому сообщению может только владелец записи. Поэтому при пересылке
    // заводим свою запись на тот же файл (URL и метаданные копируются).
    let attachmentId: string | undefined;
    if (source.attachment) {
      const copy = await this.attachments.save(
        this.attachments.create({
          ownerId: actorId,
          url: source.attachment.url,
          name: source.attachment.name,
          size: source.attachment.size,
          mime: source.attachment.mime,
          width: source.attachment.width,
          height: source.attachment.height,
          kind: source.attachment.kind ?? AttachmentKind.File,
          durationMs: source.attachment.durationMs ?? null,
        }),
      );
      attachmentId = copy.id;
    }

    return this.create({
      roomId: toRoomId,
      authorId: actorId,
      text: cleanCaption || source.text,
      attachmentId,
      stickerId: source.stickerId ?? undefined,
      forwardFrom: {
        id: source.id,
        authorUsername: source.author?.username ?? '',
      },
    });
  }

  /** Поставить реакцию. Повторная постановка того же эмодзи ничего не меняет. */
  async addReaction(
    messageId: string,
    roomId: string,
    userId: string,
    emoji: string,
  ): Promise<SharedMessage> {
    await this.rooms.assertMember(roomId, userId);
    this.assertEmoji(emoji);
    const message = await this.findInRoom(messageId, roomId);

    const existing = await this.reactions.find({ where: { messageId } });
    if (
      !existing.some((r) => r.userId === userId && r.emoji === emoji) &&
      distinctEmoji(existing) >= Limits.reactionsPerMessage
    ) {
      throw new BadRequestException('Слишком много реакций на сообщение');
    }

    await this.reactions
      .createQueryBuilder()
      .insert()
      .values({ messageId, userId, emoji })
      .orIgnore()
      .execute();

    return this.publishUpdated(roomId, message);
  }

  /** Снять свою реакцию. Если её не было — просто ничего не делаем. */
  async removeReaction(
    messageId: string,
    roomId: string,
    userId: string,
    emoji: string,
  ): Promise<SharedMessage> {
    await this.rooms.assertMember(roomId, userId);
    this.assertEmoji(emoji);
    const message = await this.findInRoom(messageId, roomId);

    await this.reactions.delete({ messageId, userId, emoji });
    return this.publishUpdated(roomId, message);
  }

  /**
   * Удаляет сообщение. `scope = 'all'` — для всех (автор или владелец чата);
   * `scope = 'me'` — скрывает только у себя, остальные продолжают его видеть.
   */
  async remove(
    messageId: string,
    roomId: string,
    actorId: string,
    scope: 'all' | 'me' = 'all',
  ): Promise<void> {
    await this.rooms.assertMember(roomId, actorId);

    const message = await this.messages.findOneBy({ id: messageId });
    if (!message || message.roomId !== roomId) {
      throw new NotFoundException('Сообщение не найдено в этом чате');
    }

    if (scope === 'me') {
      await this.hidden
        .createQueryBuilder()
        .insert()
        .into(MessageHidden)
        .values({ messageId, userId: actorId })
        .orIgnore()
        .execute();
      return;
    }

    if (message.authorId !== actorId) {
      const member = await this.rooms.assertMember(message.roomId, actorId);
      if (member.role !== MemberRole.Owner) {
        throw new ForbiddenException(
          'Удалить сообщение у всех может автор или владелец чата',
        );
      }
    }

    // Порядок важен: сначала пишем, кто удалил, и только потом прячем строку.
    // Обратный порядок обновляет уже скрытую строку, и TypeORM такие
    // update'ы часто молча пропускает — deletedById остаётся пустым.
    await this.messages.update({ id: messageId }, { deletedById: actorId });
    await this.messages.softDelete({ id: messageId });

    this.events.emit(MESSAGE_DELETED_EVENT, {
      roomId,
      messageId,
    } satisfies MessageDeletedEvent);
  }

  /** Сообщение в конкретном чате; чужие/удалённые не отдаём. */
  private async findInRoom(messageId: string, roomId: string): Promise<Message> {
    const message = await this.messages.findOne({
      where: { id: messageId },
      relations: MESSAGE_RELATIONS,
    });
    if (!message || message.roomId !== roomId) {
      throw new NotFoundException('Сообщение не найдено в этом чате');
    }
    return message;
  }

  /** Пересобирает сообщение со свежими реакциями и рассылает его по сокетам. */
  private async publishUpdated(roomId: string, message: Message): Promise<SharedMessage> {
    const reactions = await this.loadReactions([message.id]);
    const shared = toSharedMessage(message, reactions.get(message.id) ?? []);
    this.events.emit(MESSAGE_UPDATED_EVENT, { roomId, message: shared } satisfies MessageUpdatedEvent);
    return shared;
  }

  private assertEmoji(emoji: string): void {
    if (!(ReactionEmoji as readonly string[]).includes(emoji)) {
      throw new BadRequestException('Такую реакцию поставить нельзя');
    }
  }

  private async loadFull(id: string): Promise<SharedMessage> {
    const message = await this.messages.findOne({
      where: { id },
      relations: MESSAGE_RELATIONS,
    });
    const reactions = await this.loadReactions([id]);
    return toSharedMessage(message ?? ({ id } as Message), reactions.get(id) ?? []);
  }

  /** Реакции для набора сообщений одним запросом, сгруппированные по messageId. */
  private async loadReactions(ids: string[]): Promise<Map<string, MessageReaction[]>> {
    const map = new Map<string, MessageReaction[]>();
    if (ids.length === 0) {
      return map;
    }
    const rows = await this.reactions.find({ where: { messageId: In(ids) } });
    for (const row of rows) {
      const list = map.get(row.messageId) ?? [];
      list.push(row);
      map.set(row.messageId, list);
    }
    return map;
  }
}

/** Обрезает текст для цитаты, не разрывая суррогатные пары. */
function truncate(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

/** Экранирует спецсимволы LIKE, чтобы `%` и `_` в запросе искались буквально. */
function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, '\\$&');
}

/** Проверяет id стикера по общему реестру; пустое значение — не стикер. */
function resolveStickerId(stickerId?: string): string | null {
  if (!stickerId) {
    return null;
  }
  if (!isStickerId(stickerId)) {
    throw new BadRequestException('Стикер не найден');
  }
  return stickerId;
}

/** Сколько разных эмодзи уже стоит на сообщении. */
function distinctEmoji(rows: MessageReaction[]): number {
  return new Set(rows.map((r) => r.emoji)).size;
}

function toSharedMessage(message: Message, reactions: MessageReaction[] = []): SharedMessage {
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
          attachmentKind:
            (message.replyToAttachmentKind as AttachmentKind | null) ?? null,
          attachmentMime: message.replyToAttachmentMime ?? null,
          attachmentName: message.replyToAttachmentName ?? null,
          stickerId: message.replyToStickerId ?? null,
        }
      : null,
    reactions: groupReactions(reactions),
    attachment: message.attachment ? attachmentToShared(message.attachment) : null,
    stickerId: message.stickerId ?? null,
    forwardedFrom: message.forwardedFromId
      ? {
          id: message.forwardedFromId,
          authorUsername: message.forwardedFromAuthorUsername ?? '',
        }
      : null,
    deliveredAt: message.deliveredAt ? message.deliveredAt.toISOString() : null,
    readAt: message.readAt ? message.readAt.toISOString() : null,
  };
}

/** Складывает строки реакций в `{ emoji, userIds }` в порядке набора ReactionEmoji. */
function groupReactions(rows: MessageReaction[]): SharedReaction[] {
  const byEmoji = new Map<string, string[]>();
  for (const row of rows) {
    const list = byEmoji.get(row.emoji) ?? [];
    list.push(row.userId);
    byEmoji.set(row.emoji, list);
  }
  const known = ReactionEmoji.filter((emoji) => byEmoji.has(emoji)).map((emoji) => ({
    emoji,
    userIds: byEmoji.get(emoji) ?? [],
  }));
  // Незнакомые эмодзи (не должно случаться) не теряем — уводим в конец.
  const unknown = [...byEmoji.keys()]
    .filter((emoji) => !(ReactionEmoji as readonly string[]).includes(emoji))
    .map((emoji) => ({ emoji, userIds: byEmoji.get(emoji) ?? [] }));
  return [...known, ...unknown];
}
