import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  OnApplicationBootstrap,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { MemberRole, RoomType, type Room, type RoomMember } from '@messenger/shared';
import { In, Repository } from 'typeorm';
import { UsersService } from '../users/users.service.js';
import { RoomMember as RoomMemberEntity } from './room-member.entity.js';
import { Room as RoomEntity } from './room.entity.js';

@Injectable()
export class RoomsService implements OnApplicationBootstrap {
  constructor(
    @InjectRepository(RoomEntity)
    private readonly rooms: Repository<RoomEntity>,
    @InjectRepository(RoomMemberEntity)
    private readonly members: Repository<RoomMemberEntity>,
    private readonly users: UsersService,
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

  async listForUser(userId: string): Promise<Room[]> {
    const myMembers = await this.members.findBy({ userId });
    if (myMembers.length === 0) {
      return [];
    }
    const rooms = await this.rooms.find({
      where: { id: In(myMembers.map((member) => member.roomId)) },
      order: { createdAt: 'ASC' },
    });
    return rooms.map(toSharedRoom);
  }

  async getRoomForMember(roomId: string, userId: string): Promise<Room> {
    const room = await this.rooms.findOneBy({ id: roomId });
    if (!room) {
      throw new NotFoundException('Чат не найден или удалён');
    }
    await this.assertMember(roomId, userId);
    return toSharedRoom(room);
  }

  async listMembers(roomId: string, requesterId: string): Promise<RoomMember[]> {
    await this.getRoomForMember(roomId, requesterId);
    const members = await this.members.find({
      where: { roomId },
      relations: { user: true },
      order: { joinedAt: 'ASC' },
    });
    return members.map((member) => toSharedMember(member, member.user.username));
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
      return toSharedRoom(existing);
    }

    const room = await this.rooms.save(
      this.rooms.create({ type: RoomType.Private, name: null, createdById: ownerId }),
    );
    await this.members.save([
      this.members.create({ roomId: room.id, userId: ownerId, role: MemberRole.Owner }),
      this.members.create({ roomId: room.id, userId: peer.id, role: MemberRole.Member }),
    ]);
    return toSharedRoom(room);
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

  // --- Добавление и удаление участников ---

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
    if (actor.role !== MemberRole.Owner) {
      throw new ForbiddenException('Добавлять участников может только владелец чата');
    }

    const target = await this.users.findByUsername(targetUsername);
    if (!target) {
      throw new NotFoundException(`Пользователь ${targetUsername} не найден`);
    }

    const member = await this.addMemberIfAbsent(room, target.id, MemberRole.Member);
    return toSharedMember(member, target.username);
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
  }

  /** Мягко удаляет чат. Общую комнату general удалить нельзя. */
  async deleteRoom(roomId: string, actorId: string): Promise<void> {
    const room = await this.rooms.findOneBy({ id: roomId });
    if (!room) {
      throw new NotFoundException('Чат не найден или уже удалён');
    }
    const actor = await this.assertMember(roomId, actorId);

    if (room.type === RoomType.General) {
      throw new ForbiddenException('Общую комнату general удалить нельзя');
    }
    if (actor.role !== MemberRole.Owner) {
      throw new ForbiddenException('Удалить чат может только владелец');
    }

    await this.rooms.softDelete({ id: roomId });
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
}

function toSharedRoom(room: RoomEntity): Room {
  return {
    id: room.id,
    type: room.type,
    name: room.name,
    createdById: room.createdById,
    createdAt: room.createdAt.toISOString(),
  };
}

function toSharedMember(member: RoomMemberEntity, username: string): RoomMember {
  return {
    roomId: member.roomId,
    userId: member.userId,
    username,
    role: member.role,
    joinedAt: member.joinedAt.toISOString(),
  };
}
