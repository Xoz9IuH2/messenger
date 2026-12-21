import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import type { AttachmentKind } from '@messenger/shared';
import { User } from '../users/user.entity.js';

/**
 * Загруженный файл. На диске он лежит под `UPLOAD_DIR`, а тут — только
 * метаданные. `url` относительный (`/uploads/<file>`); на клиенте к нему
 * добавляется базовый адрес API.
 */
@Entity('attachments')
@Index('idx_attachments_owner', ['ownerId'])
export class Attachment {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  /** Кто загрузил — только владелец может приложить файл к сообщению. */
  @Column({ type: 'uuid' })
  ownerId!: string;

  @Column({ type: 'varchar', length: 255 })
  url!: string;

  @Column({ type: 'varchar', length: 255 })
  name!: string;

  @Column({ type: 'int' })
  size!: number;

  @Column({ type: 'varchar', length: 128 })
  mime!: string;

  @Column({ type: 'int', nullable: true })
  width!: number | null;

  @Column({ type: 'int', nullable: true })
  height!: number | null;

  /** Назначение вложения: обычный файл или голосовое сообщение. */
  @Column({ type: 'varchar', length: 16, default: 'file' })
  kind!: AttachmentKind;

  /** Длительность аудио/голосового в миллисекундах, если известна. */
  @Column({ type: 'int', nullable: true })
  durationMs!: number | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt!: Date;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'ownerId' })
  owner!: User;
}
