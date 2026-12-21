import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  OnApplicationBootstrap,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import {
  Limits,
  MemberRole,
  RoomType,
  type AttachmentKind,
  type Room,
  type RoomLastMessage,
  type RoomMember,
  type RoomPeer,
} from '@messenger/shared';
import { In, Repository } from 'typeorm';
import { Message } from '../messages/message.entity.js';
import { UsersService } from '../users/users.service.js';
import { RoomMember as RoomMemberEntity } from './room-member.entity.js';
import { Room as RoomEntity } from './room.entity.js';

/**
 * Внутреннее событие: комнату удалили, надо оповестить сокеты.
 * Через шину событий, а не напрямую в ChatGateway: иначе модули
 * зацикливаются (чату нужен rooms, комнатам — чат).
 */
export const ROOM_DELETED_EVENT = 'room.deleted';

export interface RoomDeletedEvent {
  roomId: string;
  deletedById: string;
}

/**
 * Внутреннее событие: состав/название чата изменились — надо сказать клиентам
 * этих пользователей перечитать список чатов. Отдельный сигнал нужен потому,
 * что добавленный участник ещё не сидит в сокет-комнате чата.
 */
export const ROOM_UPDATED_EVENT = 'room.updated';

export interface RoomUpdatedEvent {
  roomId: string;
  userIds: string[];
}

/** Строка, которую отдаёт getRawMany() для последнего сообщения. */
interface LastMessageRow {
  id: string;
  roomId: string;
  text: string;
  // Сырое значение драйвера: pg отдаёт timestamp строкой, поэтому Date напрямую не зовём.
  createdAt: string | Date;
  authorUsername: string;
  stickerId: string | null;
  attachmentKind: string | null;
  attachmentMime: string | null;
  attachmentName: string | null;
}

@Injectable()
export class RoomsService implements OnApplicationBootstrap {
  constructor(
    @InjectRepository(RoomEntity)
    private readonly rooms: Repository<RoomEntity>,
    @InjectRepository(RoomMemberEntity)
    private readonly members: Repository<RoomMemberEntity>,
    // Репозиторий сообщений берём напрямую, а не через MessagesService:
    // тот сам на этом сервисе и зависит, получился бы цикл.
    @InjectRepository(Message)
    private readonly messages: Repository<Message>,
    private readonly users: UsersService,
    private readonly events: EventEmitter2,
  ) {}

  /** Общая комната general должна существовать всегда — создаём её при старте. */
  async onApplicationBootstrap(): Promise<void> {
    const general = await this.getOrCreateGeneralRoom();
    console.log(`[rooms] общая комната на месте: ${general.name} (${general.id})`);
  }

  // --- Членство: единственное место, где решается, кому можно что ---

  async isMember(roomId: string, userId: string): Promise<boolean> {
    return (await this.members.countBy({ roomId, userId })) > 0;
  }

  /**
   * Главная проверка доступа во всём проекте: кто угодно получает 403,
   * если он не состоит в чате. Никакой «админки, чтобы посмотреть все переписки».
   */
  async assertMember(roomId: string, userId: string): Promise<RoomMemberEntity> {
    const member = await this.members.findOneBy({ roomId, userId });
    if (!member) {
      throw new ForbiddenException('Ты не участник этого чата');
    }
    return member;
  }

  // --- Общая комната ---

  async getOrCreateGeneralRoom(): Promise<RoomEntity> {
    const existing = await this.rooms.findOne({ where: { type: RoomType.General } });
    if (existing) {
      return existing;
    }
    return this.rooms.save(
      this.rooms.create({ type: RoomType.General, name: 'general', createdById: null }),
    );
  }

  /** Новый пользователь сразу становится участником general. */
  async joinGeneral(userId: string): Promise<void> {
    const general = await this.getOrCreateGeneralRoom();
    await this.addMemberIfAbsent(general, userId, MemberRole.Member);
  }

  // --- Списки и выборки ---

  /**
   * Список чатов для UI: мои комнаты + собеседник по личке + последнее
   * сообщение. Порядок: чаты с более новым последним сообщением выше,
   * пустые — внизу, от новых к старым.
   */
  async listForUser(userId: string): Promise<Room[]> {
    const myMembers = await this.members.findBy({ userId });
    if (myMembers.length === 0) {
      return [];
    }
    const rooms = await this.rooms.find({
      where: { id: In(myMembers.map((member) => member.roomId)) },
    });
    return (await this.toClientRooms(rooms, userId)).sort(compareRooms);
  }

  /** Дополняет комнаты данными для отрисовки списка: peer, lastMessage и unread. */
  private async toClientRooms(rooms: RoomEntity[], userId: string): Promise<Room[]> {
    if (rooms.length === 0) {
      return [];
    }
    const roomIds = rooms.map((room) => room.id);
    const privateIds = rooms
      .filter((room) => room.type === RoomType.Private)
      .map((room) => room.id);

    const [peers, lastMessages, unread, myMemberships] = await Promise.all([
      this.peersByRoom(privateIds, userId),
      this.lastMessagesByRoom(roomIds, userId),
      this.unreadCountsByRoom(roomIds, userId),
      this.members.find({ where: { userId, roomId: In(roomIds) } as any }),
    ]);
    const myByRoom = new Map(myMemberships.map((m) => [m.roomId, m]));

    return rooms.map((room) => {
      const my = myByRoom.get(room.id);
      return toSharedRoom(
        room,
        peers.get(room.id) ?? null,
        lastMessages.get(room.id) ?? null,
        unread.get(room.id) ?? 0,
        !!my?.pinnedAt,
        my?.muted ?? false,
      );
    }).sort((a, b) => {
      if ((a.pinned ?? false) !== (b.pinned ?? false)) return a.pinned ? -1 : 1;
      return compareRooms(a, b);
    });
  }

  /** Кто собеседник в каждой личке: любой участник, кроме меня самого. */
  private async peersByRoom(roomIds: string[], userId: string): Promise<Map<string, RoomPeer>> {
    const peers = new Map<string, RoomPeer>();
    if (roomIds.length === 0) {
      return peers;
    }

    const members = await this.members.find({
      where: { roomId: In(roomIds) },
      relations: { user: true },
    });

    for (const member of members) {
      if (member.userId === userId || peers.has(member.roomId)) {
        continue;
      }
      // Личка сейчас только для двоих, поэтому «первый не я» — это и есть собеседник.
      peers.set(member.roomId, {
        id: member.userId,
        username: member.user.username,
        avatarUrl: member.user.avatarUrl ?? null,
      });
    }
    return peers;
  }

  /**
   * Последнее видимое сообщение по каждому чату — одним запросом.
   * DISTINCT ON (roomId) оставляет самую свежую строку на каждый чат.
   */
  private async lastMessagesByRoom(
    roomIds: string[],
    userId: string,
  ): Promise<Map<string, RoomLastMessage>> {
    const result = new Map<string, RoomLastMessage>();
    if (roomIds.length === 0) {
      return result;
    }

    const rows = await this.messages
      .createQueryBuilder('message')
      .leftJoin('users', 'author', 'author.id = message."authorId"')
      .leftJoin('attachments', 'attachment', 'attachment.id = message."attachmentId"')
      .select(
        'DISTINCT ON (message."roomId") message."id", message."roomId", message."text", message."createdAt", message."stickerId", author."username" AS "authorUsername", attachment."kind" AS "attachmentKind", attachment."mime" AS "attachmentMime", attachment."name" AS "attachmentName"',
      )
      .where('message."roomId" IN (:...roomIds)', { roomIds })
      // TypeORM сам добавляет "deletedAt IS NULL"; пишем явно, чтобы это
      // не было тайной и не отвалилось при смене настроек репозитория.
      .andWhere('message."deletedAt" IS NULL')
      // Сообщения, скрытые этим пользователем у себя, не считаем последними.
      .andWhere(
        'NOT EXISTS (SELECT 1 FROM message_hidden mh WHERE mh."messageId" = message."id" AND mh."userId" = :userId)',
        { userId },
      )
      .orderBy('message."roomId"', 'ASC')
      .addOrderBy('message."createdAt"', 'DESC')
      .getRawMany<LastMessageRow>();

    for (const row of rows) {
      result.set(row.roomId, {
        id: row.id,
        text: row.text,
        createdAt: new Date(row.createdAt).toISOString(),
        authorUsername: row.authorUsername,
        stickerId: row.stickerId ?? null,
        attachmentKind: (row.attachmentKind as AttachmentKind | null) ?? null,
        attachmentMime: row.attachmentMime ?? null,
        attachmentName: row.attachmentName ?? null,
      });
    }
    return result;
  }

  /**
   * Непрочитанные по каждому чату: сколько чужих (не моих) видимых сообщений
   * пришло после того, как я в последний раз открывал чат. За точку отсчёта
   * берём `lastReadAt`, а если не читал ни разу — момент вступления `joinedAt`.
   * Считаем одним запросом с группировкой по комнате.
   */
  private async unreadCountsByRoom(
    roomIds: string[],
    userId: string,
  ): Promise<Map<string, number>> {
    const result = new Map<string, number>();
    if (roomIds.length === 0) {
      return result;
    }

    const rows = await this.messages
      .createQueryBuilder('message')
      // Присоединяем мою строку участника: из неё берём точку отсчёта.
      .innerJoin(
        RoomMemberEntity,
        'member',
        'member."roomId" = message."roomId" AND member."userId" = :userId',
        { userId },
      )
      .select('message."roomId"', 'roomId')
      .addSelect('COUNT(*)', 'count')
      .where('message."roomId" IN (:...roomIds)', { roomIds })
      .andWhere('message."deletedAt" IS NULL')
      .andWhere('message."authorId" <> :userId', { userId })
      .andWhere(
        'NOT EXISTS (SELECT 1 FROM message_hidden mh WHERE mh."messageId" = message."id" AND mh."userId" = :userId)',
        { userId },
      )
      .andWhere(
        'message."createdAt" > COALESCE(member."lastReadAt", member."joinedAt")',
      )
      .groupBy('message."roomId"')
      .getRawMany<{ roomId: string; count: string }>();

    for (const row of rows) {
      result.set(row.roomId, Number(row.count));
    }
    return result;
  }

  /** Отметить чат прочитанным: точка отсчёта непрочитанных сдвигается на «сейчас». */
  async markRead(roomId: string, userId: string): Promise<string[]> {
    await this.assertMember(roomId, userId);
    const now = new Date();
    await this.members.update({ roomId, userId }, { lastReadAt: now });

    // Помечаем чужие сообщения как прочитанные (и доставленные) — для статусов.
    const result = await this.members.manager.query(
      `UPDATE "messages"
          SET "readAt" = $1,
              "deliveredAt" = COALESCE("deliveredAt", $1)
        WHERE "roomId" = $2
          AND "authorId" <> $3
          AND "deletedAt" IS NULL
          AND "readAt" IS NULL
      RETURNING "id"`,
      [now.toISOString(), roomId, userId],
    );
    return (result as Array<{ id: string }>).map((r) => r.id);
  }

  async getRoomForMember(roomId: string, userId: string): Promise<Room> {
    const room = await this.rooms.findOneBy({ id: roomId });
    if (!room) {
      throw new NotFoundException('Чат не найден или удалён');
    }
    await this.assertMember(roomId, userId);
    // Формат тот же, что и в списке: с peer и lastMessage.
    const [clientRoom] = await this.toClientRooms([room], userId);
    return clientRoom;
  }

  async listMembers(roomId: string, requesterId: string): Promise<RoomMember[]> {
    await this.getRoomForMember(roomId, requesterId);
    const members = await this.members.find({
      where: { roomId },
      relations: { user: true },
      order: { joinedAt: 'ASC' },
    });
    return members.map((member) =>
      toSharedMember(member, member.user.username, member.user.avatarUrl ?? null),
    );
  }

  async updateSettings(
    roomId: string,
    userId: string,
    patch: { pinned?: boolean; muted?: boolean },
  ): Promise<Room> {
    await this.assertMember(roomId, userId);
    const update: Partial<RoomMemberEntity> = {};
    if (typeof patch.pinned === 'boolean') {
      update.pinnedAt = patch.pinned ? new Date() : null;
    }
    if (typeof patch.muted === 'boolean') {
      update.muted = patch.muted;
    }
    if (Object.keys(update).length > 0) {
      await this.members.update({ roomId, userId }, update);
    }
    return this.getRoomForMember(roomId, userId);
  }

  // --- Личка ---

  /** Создаёт (или находит существующую) личку между двумя пользователями. */
  async createDirectRoom(ownerId: string, peerUsername: string): Promise<Room> {
    const peer = await this.users.findByUsername(peerUsername);
    if (!peer) {
      throw new NotFoundException(`Пользователь ${peerUsername} не найден`);
    }
    if (peer.id === ownerId) {
      throw new BadRequestException('Нельзя создать личку с самим собой');
    }

    const existing = await this.findDirectRoom(ownerId, peer.id);
    if (existing) {
      const [clientRoom] = await this.toClientRooms([existing], ownerId);
      return clientRoom;
    }

    const room = await this.rooms.save(
      this.rooms.create({ type: RoomType.Private, name: null, createdById: ownerId }),
    );
    await this.members.save([
      this.members.create({ roomId: room.id, userId: ownerId, role: MemberRole.Owner }),
      this.members.create({ roomId: room.id, userId: peer.id, role: MemberRole.Member }),
    ]);
    const [clientRoom] = await this.toClientRooms([room], ownerId);
    return clientRoom;
  }

  private async findDirectRoom(userId: string, peerId: string): Promise<RoomEntity | null> {
    const myRooms = await this.members.findBy({ userId });
    if (myRooms.length === 0) {
      return null;
    }

    const privateRooms = await this.rooms.find({
      where: { id: In(myRooms.map((member) => member.roomId)), type: RoomType.Private },
    });
    if (privateRooms.length === 0) {
      return null;
    }

    const shared = await this.members.findBy({
      roomId: In(privateRooms.map((room) => room.id)),
      userId: peerId,
    });
    const common = shared[0];
    if (!common) {
      return null;
    }
    return privateRooms.find((room) => room.id === common.roomId) ?? null;
  }

  // --- Групповые чаты ---

  /**
   * Создать групповой чат. Владелец — создатель. Остальных резолвим по
   * username: несуществующих молча пропускаем (как в контактах), себя в
   * списке игнорируем, дубликаты схлопываем.
   */
  async createGroupRoom(
    ownerId: string,
    name: string,
    memberUsernames: string[],
  ): Promise<Room> {
    const uniqueLower = [
      ...new Set(memberUsernames.map((username) => username.trim().toLowerCase())),
    ].filter((username) => username.length > 0);

    const invited = (await this.users.findByUsernames(uniqueLower)).filter(
      (user) => user.id !== ownerId,
    );

    if (invited.length + 1 > Limits.groupMaxMembers) {
      throw new BadRequestException(
        `В группе не может быть больше ${Limits.groupMaxMembers} участников`,
      );
    }

    const room = await this.rooms.save(
      this.rooms.create({ type: RoomType.Group, name, createdById: ownerId }),
    );
    await this.members.save([
      this.members.create({ roomId: room.id, userId: ownerId, role: MemberRole.Owner }),
      ...invited.map((user) =>
        this.members.create({
          roomId: room.id,
          userId: user.id,
          role: MemberRole.Member,
        }),
      ),
    ]);

    this.notifyRoomUpdated(
      room.id,
      invited.map((user) => user.id),
    );

    const [clientRoom] = await this.toClientRooms([room], ownerId);
    return clientRoom;
  }

  /** Переименовать группу. Только владелец. */
  async renameRoom(roomId: string, actorId: string, name: string): Promise<Room> {
    const room = await this.rooms.findOneBy({ id: roomId });
    if (!room) {
      throw new NotFoundException('Чат не найден или удалён');
    }
    const actor = await this.assertMember(roomId, actorId);
    if (room.type !== RoomType.Group) {
      throw new ForbiddenException('Переименовать можно только групповой чат');
    }
    if (actor.role !== MemberRole.Owner) {
      throw new ForbiddenException('Переименовать группу может только владелец');
    }

    await this.rooms.update({ id: roomId }, { name });
    room.name = name;

    const members = await this.members.findBy({ roomId });
    this.notifyRoomUpdated(
      roomId,
      members.map((member) => member.userId),
    );

    const [clientRoom] = await this.toClientRooms([room], actorId);
    return clientRoom;
  }

  // --- Добавление и удаление участников ---

  /**
   * Добавление участников. В general нельзя (там все и так есть), в личку
   * нельзя (она только для двоих), в группу — только владелец.
   */
  async addMember(roomId: string, actorId: string, targetUsername: string): Promise<RoomMember> {
    const room = await this.rooms.findOneBy({ id: roomId });
    if (!room) {
      throw new NotFoundException('Чат не найден или удалён');
    }
    const actor = await this.assertMember(roomId, actorId);

    if (room.type === RoomType.General) {
      throw new ForbiddenException(
        'В общую комнату добавлять нельзя: туда попадают все при регистрации',
      );
    }
    if (room.type === RoomType.Private) {
      throw new ForbiddenException('В личку добавлять нельзя: она только для двоих');
    }
    if (actor.role !== MemberRole.Owner) {
      throw new ForbiddenException('Добавлять участников может только владелец группы');
    }

    const target = await this.users.findByUsername(targetUsername);
    if (!target) {
      throw new NotFoundException(`Пользователь ${targetUsername} не найден`);
    }

    const existing = await this.members.findOneBy({ roomId, userId: target.id });
    if (existing) {
      return toSharedMember(existing, target.username, target.avatarUrl ?? null);
    }

    const count = await this.members.countBy({ roomId });
    if (count >= Limits.groupMaxMembers) {
      throw new BadRequestException(
        `В группе уже максимум участников (${Limits.groupMaxMembers})`,
      );
    }

    const member = await this.members.save(
      this.members.create({ roomId, userId: target.id, role: MemberRole.Member }),
    );
    this.notifyRoomUpdated(roomId, [target.id]);
    return toSharedMember(member, target.username, target.avatarUrl ?? null);
  }

  /**
   * Убрать участника: либо выходишь сам (targetUserId === actorId),
   * либо владелец кикает кого-то. Владельца удалить нельзя.
   */
  async removeMember(roomId: string, actorId: string, targetUserId: string): Promise<void> {
    const actor = await this.assertMember(roomId, actorId);

    if (targetUserId !== actorId && actor.role !== MemberRole.Owner) {
      throw new ForbiddenException('Убирать других участников может только владелец чата');
    }

    const target = await this.members.findOneBy({ roomId, userId: targetUserId });
    if (!target) {
      throw new NotFoundException('Пользователь не состоит в этом чате');
    }
    if (target.role === MemberRole.Owner) {
      throw new ForbiddenException('Владельца чата убрать нельзя');
    }

    await this.members.delete({ roomId, userId: targetUserId });
    // Кикнутому надо убрать чат из списка без перезагрузки; сам выходящий и
    // так знает. Личка: у оставшегося peer станет null — фронт это уже умеет.
    if (targetUserId !== actorId) {
      this.notifyRoomUpdated(roomId, [targetUserId]);
    }
  }

  /** Группу может удалить только владелец; личку — любой участник. */
  async deleteRoom(roomId: string, actorId: string): Promise<void> {
    const room = await this.rooms.findOneBy({ id: roomId });
    if (!room) {
      throw new NotFoundException('Чат не найден или уже удалён');
    }
    const actor = await this.assertMember(roomId, actorId);

    if (room.type === RoomType.General) {
      throw new ForbiddenException('Общую комнату general удалить нельзя');
    }

    // Личку может удалить любой участник, не только владелец: иначе фронту
    // пришлось бы выходить через members, оставляя у второго «мёртвую личку»
    // (peer=null). Для групп — только владелец (групп пока нет, ветка на будущее).
    if (room.type !== RoomType.Private && actor.role !== MemberRole.Owner) {
      throw new ForbiddenException('Удалить чат может только владелец');
    }

    await this.rooms.softDelete({ id: roomId });
    // Оповещаем сокеты уже после удаления: ChatGateway разошлёт room:deleted
    // всем, кто сидел в комнате (включая второго участника лички).
    this.events.emit(ROOM_DELETED_EVENT, {
      roomId,
      deletedById: actorId,
    } satisfies RoomDeletedEvent);
  }

  private async addMemberIfAbsent(
    room: RoomEntity,
    userId: string,
    role: MemberRole,
  ): Promise<RoomMemberEntity> {
    const existing = await this.members.findOneBy({ roomId: room.id, userId });
    if (existing) {
      return existing;
    }
    return this.members.save(this.members.create({ roomId: room.id, userId, role }));
  }

  /** Сказать клиентам этих пользователей перечитать список чатов. */
  private notifyRoomUpdated(roomId: string, userIds: string[]): void {
    if (userIds.length === 0) {
      return;
    }
    this.events.emit(ROOM_UPDATED_EVENT, {
      roomId,
      userIds,
    } satisfies RoomUpdatedEvent);
  }
}

function toSharedRoom(
  room: RoomEntity,
  peer: RoomPeer | null,
  lastMessage: RoomLastMessage | null,
  unreadCount: number,
  pinned = false,
  muted = false,
): Room {
  return {
    id: room.id,
    type: room.type,
    name: room.name,
    createdById: room.createdById,
    createdAt: room.createdAt.toISOString(),
    peer,
    lastMessage,
    unreadCount,
    pinned,
    muted,
  };
}

/**
 * Порядок чатов для UI: сначала те, где было последнее сообщение (свежие выше),
 * чаты без сообщений — внизу, от новых к старым.
 */
function compareRooms(a: Room, b: Room): number {
  const aTime = a.lastMessage ? Date.parse(a.lastMessage.createdAt) : null;
  const bTime = b.lastMessage ? Date.parse(b.lastMessage.createdAt) : null;

  if (aTime !== null && bTime !== null) {
    return bTime - aTime;
  }
  if (aTime !== null) {
    return -1;
  }
  if (bTime !== null) {
    return 1;
  }
  return Date.parse(b.createdAt) - Date.parse(a.createdAt);
}

function toSharedMember(
  member: RoomMemberEntity,
  username: string,
  avatarUrl: string | null = null,
): RoomMember {
  return {
    roomId: member.roomId,
    userId: member.userId,
    username,
    role: member.role,
    joinedAt: member.joinedAt.toISOString(),
    avatarUrl,
    muted: member.muted ?? false,
  };
}
