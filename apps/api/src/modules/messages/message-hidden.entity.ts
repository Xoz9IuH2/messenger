import { Column, Entity, Index, PrimaryColumn } from 'typeorm';

/**
 * Сообщение, скрытое пользователем только у себя («Удалить у себя»).
 * Для остальных участников чата сообщение продолжает существовать.
 */
@Entity('message_hidden')
@Index('idx_message_hidden_user', ['userId'])
export class MessageHidden {
  @PrimaryColumn('uuid')
  messageId!: string;

  @PrimaryColumn('uuid')
  userId!: string;

  @Column({ type: 'timestamptz', default: () => 'now()' })
  hiddenAt!: Date;
}
