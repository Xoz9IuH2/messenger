import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  Unique,
} from 'typeorm';
import { User } from '../users/user.entity.js';
import { Message } from './message.entity.js';

/**
 * Реакция одного пользователя на одно сообщение одним эмодзи.
 * Уникальность `(messageId, userId, emoji)` не даёт поставить реакцию дважды.
 */
@Entity('message_reactions')
@Unique('uq_message_reactions', ['messageId', 'userId', 'emoji'])
@Index('idx_message_reactions_message', ['messageId'])
export class MessageReaction {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'uuid' })
  messageId!: string;

  @Column({ type: 'uuid' })
  userId!: string;

  /** Один эмодзи из фиксированного набора `ReactionEmoji`. */
  @Column({ type: 'varchar', length: 16 })
  emoji!: string;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt!: Date;

  @ManyToOne(() => Message, (message) => message.reactions, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'messageId' })
  message!: Message;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'userId' })
  user!: User;
}
