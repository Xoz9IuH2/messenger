import {
  Column,
  CreateDateColumn,
  DeleteDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { Room } from '../rooms/room.entity.js';
import { User } from '../users/user.entity.js';

/**
 * Сообщение. Сервер хранит всё, что нужно для истории:
 * кто написал (authorId), в каком чате (roomId), когда (createdAt) и что (text).
 */
@Entity('messages')
@Index('idx_messages_room_created', ['roomId', 'createdAt'])
export class Message {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'uuid' })
  roomId!: string;

  @Column({ type: 'uuid' })
  authorId!: string;

  @Column({ type: 'text' })
  text!: string;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt!: Date;

  @Column({ type: 'timestamptz', nullable: true })
  editedAt!: Date | null;

  /**
   * Ответ на другое сообщение. Храним и ссылку, и снимок (автор + текст):
   * цитата не ломается, если исходное сообщение отредактируют или удалят.
   */
  @Column({ type: 'uuid', nullable: true })
  replyToId!: string | null;

  @Column({ type: 'varchar', length: 64, nullable: true })
  replyToAuthorUsername!: string | null;

  @Column({ type: 'text', nullable: true })
  replyToText!: string | null;

  /**
   * Мягкое удаление: сообщение исчезает из истории, но запись остаётся в БД.
   * Само удаление ещё не вызывается из UI — но модель уже готова.
   */
  @DeleteDateColumn({ type: 'timestamptz', nullable: true })
  deletedAt!: Date | null;

  @Column({ type: 'uuid', nullable: true })
  deletedById!: string | null;

  @ManyToOne(() => Room, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'roomId' })
  room!: Room;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'authorId' })
  author!: User;
}
