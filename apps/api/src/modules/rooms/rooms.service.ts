import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  OnApplicationBootstrap,
} from '@nestjs/common';
import { MemberRole, RoomType, type Room, type RoomMember } from '@messenger/shared';
import { randomUUID } from 'node:crypto';
import { UsersService } from '../users/users.service.js';

interface StoredRoom {
  id: string;
  type: RoomType;
  name: string | null;
  createdById: string | null;
  createdAt: Date;
  deleted: boolean;
}

interface StoredMember {
  roomId: string;
  userId: string;
  role: MemberRole;
  joinedAt: Date;
}

@Injectable()
export class RoomsService implements OnApplicationBootstrap {
  private readonly rooms = new Map<string, StoredRoom>();
  private readonly members: StoredMember[] = [];

  constructor(private readonly users: UsersService) {}

  onApplicationBootstrap() {
    this.getOrCreateGeneralRoom();
  }

  getOrCreateGeneralRoom(): StoredRoom {
    const existing = [...this.rooms.values()].find(
      (room) => room.type === RoomType.General && !room.deleted,
    );
    if (existing) {
      return existing;
    }
    const room: StoredRoom = {
      id: randomUUID(),
      type: RoomType.General,
      name: 'general',
      createdById: null,
      createdAt: new Date(),
      deleted: false,
    };
    this.rooms.set(room.id, room);
    return room;
  }

  joinGeneral(userId: string) {
    this.addMemberIfAbsent(this.getOrCreateGeneralRoom(), userId, MemberRole.Member);
  }

  isMember(roomId: string, userId: string): boolean {
    return this.members.some((member) => member.roomId === roomId && member.userId === userId);
  }

  assertMember(roomId: string, userId: string): StoredMember {
    const member = this.members.find((item) => item.roomId === roomId && item.userId === userId);
    if (!member) {
      throw new ForbiddenException('Ты не участник этого чата');
    }
    return member;
  }

  listForUser(userId: string): Room[] {
    const roomIds = this.members.filter((member) => member.userId === userId).map((m) => m.roomId);
    return [...this.rooms.values()]
      .filter((room) => !room.deleted && roomIds.includes(room.id))
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
      .map(toSharedRoom);
  }

  getRoomForMember(roomId: string, userId: string): Room {
    const room = this.rooms.get(roomId);
    if (!room || room.deleted) {
      throw new NotFoundException('Чат не найден или удалён');
    }
    this.assertMember(roomId, userId);
    return toSharedRoom(room);
  }

  listMembers(roomId: string, requesterId: string): RoomMember[] {
    this.getRoomForMember(roomId, requesterId);
    return this.members
      .filter((member) => member.roomId === roomId)
      .map((member) => {
        const user = this.users.findById(member.userId);
        return {
          roomId: member.roomId,
          userId: member.userId,
          username: user?.username ?? member.userId,
          role: member.role,
          joinedAt: member.joinedAt.toISOString(),
        };
      });
  }

  createDirectRoom(ownerId: string, peerUsername: string): Room {
    const peer = this.users.findByUsername(peerUsername);
    if (!peer) {
      throw new NotFoundException(`Пользователь ${peerUsername} не найден`);
    }
    if (peer.id === ownerId) {
      throw new BadRequestException('Нельзя создать личку с самим собой');
    }
    const existing = this.findDirectRoom(ownerId, peer.id);
    if (existing) return toSharedRoom(existing);

    const room: StoredRoom = {
      id: randomUUID(),
      type: RoomType.Private,
      name: null,
      createdById: ownerId,
      createdAt: new Date(),
      deleted: false,
    };
    this.rooms.set(room.id, room);
    this.members.push(
      { roomId: room.id, userId: ownerId, role: MemberRole.Owner, joinedAt: new Date() },
      { roomId: room.id, userId: peer.id, role: MemberRole.Member, joinedAt: new Date() },
    );
    return toSharedRoom(room);
  }

  addMember(roomId: string, actorId: string, targetUsername: string): RoomMember {
    const room = this.rooms.get(roomId);
    if (!room || room.deleted) {
      throw new NotFoundException('Чат не найден или удалён');
    }
    const actor = this.assertMember(roomId, actorId);
    if (room.type === RoomType.General) {
      throw new ForbiddenException('В общую комнату добавлять нельзя');
    }
    if (room.type === RoomType.Private) {
      throw new ForbiddenException('В личку нельзя добавлять третьего');
    }
    if (actor.role !== MemberRole.Owner) {
      throw new ForbiddenException('Добавлять участников может только владелец чата');
    }
    const target = this.users.findByUsername(targetUsername);
    if (!target) {
      throw new NotFoundException(`Пользователь ${targetUsername} не найден`);
    }
    const member = this.addMemberIfAbsent(room, target.id, MemberRole.Member);
    return {
      roomId: member.roomId,
      userId: member.userId,
      username: target.username,
      role: member.role,
      joinedAt: member.joinedAt.toISOString(),
    };
  }

  private findDirectRoom(userId: string, peerId: string): StoredRoom | null {
    const myRooms = this.members.filter((member) => member.userId === userId).map((m) => m.roomId);
    for (const roomId of myRooms) {
      const room = this.rooms.get(roomId);
      if (!room || room.deleted || room.type !== RoomType.Private) continue;
      if (this.members.some((member) => member.roomId === roomId && member.userId === peerId)) {
        return room;
      }
    }
    return null;
  }

  private addMemberIfAbsent(room: StoredRoom, userId: string, role: MemberRole): StoredMember {
    const existing = this.members.find((member) => member.roomId === room.id && member.userId === userId);
    if (existing) return existing;
    const member: StoredMember = { roomId: room.id, userId, role, joinedAt: new Date() };
    this.members.push(member);
    return member;
  }
}

function toSharedRoom(room: StoredRoom): Room {
  return {
    id: room.id,
    type: room.type,
    name: room.name,
    createdById: room.createdById,
    createdAt: room.createdAt.toISOString(),
  };
}
