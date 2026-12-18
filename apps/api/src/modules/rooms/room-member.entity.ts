import { MemberRole } from '@messenger/shared';
import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
} from 'typeorm';
import { User } from '../users/user.entity.js';
import { Room } from './room.entity.js';

/**
 * Участник чата. Строка есть — значит человек состоит в чате.
 * Нет строки — не состоит: и не видит комнату, и не получает её историю.
 */
@Entity('room_members')
@Index('idx_room_members_user', ['userId'])
@Index('idx_room_members_room_joined', ['roomId', 'joinedAt'])
export class RoomMember {
  @PrimaryColumn('uuid')
  roomId!: string;

  @PrimaryColumn('uuid')
  userId!: string;

  @Column({ type: 'enum', enum: Object.values(MemberRole), default: MemberRole.Member })
  role!: MemberRole;

  @CreateDateColumn({ type: 'timestamptz' })
  joinedAt!: Date;

  /**
   * Когда участник последний раз читал чат. NULL — не открывал с момента
   * вступления; тогда непрочитанным считается всё после `joinedAt`.
   */
  @Column({ type: 'timestamptz', nullable: true })
  lastReadAt!: Date | null;

  /** Закреплён ли чат для этого участника. */
  @Column({ type: 'timestamptz', nullable: true })
  pinnedAt!: Date | null;

  /** Отключены ли уведомления для этого чата. */
  @Column({ type: 'boolean', default: false })
  muted!: boolean;

  @ManyToOne(() => Room, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'roomId' })
  room!: Room;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'userId' })
  user!: User;
}
