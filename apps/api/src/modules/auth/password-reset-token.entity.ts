import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { User } from '../users/user.entity.js';

/**
 * Одноразовая ссылка на сброс пароля.
 *
 * В базе лежит только sha256 от токена: если таблица утечёт, злоумышленник
 * не сможет применить найденные строки. Сам токен приходит только в письме.
 */
@Entity('password_reset_tokens')
@Index('idx_password_reset_tokens_user', ['userId'])
export class PasswordResetToken {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'uuid' })
  userId!: string;

  @Index('UQ_password_reset_tokens_tokenHash', { unique: true })
  @Column({ type: 'char', length: 64 })
  tokenHash!: string;

  /**
   * Назначение токена: 'reset' (забыл пароль) или 'change' (меняю из настроек).
   * Не даёт использовать токен одного вида вместо другого.
   */
  @Column({ type: 'varchar', length: 16, default: 'reset' })
  kind!: 'reset' | 'change';

  @Column({ type: 'timestamptz' })
  expiresAt!: Date;

  /** Отметка об использовании: токен можно применить только один раз. */
  @Column({ type: 'timestamptz', nullable: true })
  usedAt!: Date | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt!: Date;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'userId', foreignKeyConstraintName: 'FK_password_reset_tokens_user' })
  user!: User;
}
