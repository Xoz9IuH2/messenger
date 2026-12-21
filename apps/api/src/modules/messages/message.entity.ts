import {
  Column,
  CreateDateColumn,
  DeleteDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { Room } from '../rooms/room.entity.js';
import { User } from '../users/user.entity.js';
import { Attachment } from '../attachments/attachment.entity.js';
import { MessageReaction } from './message-reaction.entity.js';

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

  /** id стикера из общего реестра `STICKERS` или null. */
  @Column({ type: 'varchar', length: 64, nullable: true })
  stickerId!: string | null;

  @Column({ type: 'varchar', length: 64, nullable: true })
  replyToAuthorUsername!: string | null;

  @Column({ type: 'text', nullable: true })
  replyToText!: string | null;

  /** Медиа-подсказка цитаты: тип/ MIME / имя вложения исходного сообщения. */
  @Column({ type: 'varchar', length: 16, nullable: true })
  replyToAttachmentKind!: string | null;

  @Column({ type: 'varchar', length: 128, nullable: true })
  replyToAttachmentMime!: string | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  replyToAttachmentName!: string | null;

  @Column({ type: 'varchar', length: 64, nullable: true })
  replyToStickerId!: string | null;

  /** Вложение сообщения (одно на сообщение) или null. */
  @Column({ type: 'uuid', nullable: true })
  attachmentId!: string | null;

  @ManyToOne(() => Attachment, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'attachmentId' })
  attachment!: Attachment | null;

  /**
   * Пересылка. Храним снимок источника: id и username автора исходного
   * сообщения — чтобы подпись «переслано от» жила даже после удаления источника.
   */
  @Column({ type: 'uuid', nullable: true })
  forwardedFromId!: string | null;

  @Column({ type: 'varchar', length: 64, nullable: true })
  forwardedFromAuthorUsername!: string | null;

  /** Когда сообщение было доставлено получателю (хотя бы одному). */
  @Column({ type: 'timestamptz', nullable: true })
  deliveredAt!: Date | null;

  /** Когда сообщение было прочитано получателем (хотя бы одним). */
  @Column({ type: 'timestamptz', nullable: true })
  readAt!: Date | null;

  @OneToMany(() => MessageReaction, (reaction) => reaction.message)
  reactions!: MessageReaction[];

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
