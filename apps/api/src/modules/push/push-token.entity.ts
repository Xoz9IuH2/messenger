import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { User } from '../users/user.entity.js';

/** Платформы, с которых пришёл токен. В БД — enum, в API — те же строки. */
export const PushPlatform = {
  Ios: 'ios',
  Android: 'android',
  Web: 'web',
} as const;

export type PushPlatform = (typeof PushPlatform)[keyof typeof PushPlatform];

export const PUSH_PLATFORMS = Object.values(PushPlatform);

/**
 * Токен устройства для push-уведомлений.
 *
 * Ключевое правило схемы: `token` уникален глобально, а не в паре с userId.
 * Один физический телефон в каждый момент принадлежит одному аккаунту,
 * поэтому при входе другим пользователем строка перепривязывается, а не
 * дублируется. Подробности — в PushTokensService.
 */
@Entity('push_tokens')
@Index('idx_push_tokens_user', ['userId'])
export class PushToken {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'uuid' })
  userId!: string;

  /** Сырой токен FCM/APNs: по нему отправляем, поэтому храним как есть. */
  @Column({ type: 'varchar', length: 4096, unique: true })
  token!: string;

  @Column({
    type: 'enum',
    enum: PUSH_PLATFORMS,
    enumName: 'push_tokens_platform_enum',
  })
  platform!: PushPlatform;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt!: Date;

  /** Последняя регистрация токена: обновляется и при перепривязке. */
  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt!: Date;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'userId' })
  user!: User;
}
