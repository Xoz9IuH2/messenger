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
 * Запрос на вход по QR-коду.
 *
 * Сценарий: незалогиненный браузер создаёт запрос и рисует QR, телефон
 * (уже залогиненный) сканирует и подтверждает вход. Браузер опрашивает статус
 * и получает токен.
 *
 * В базе лежат только sha256-хэши `code` и `secret`:
 * - `code` попадает в QR (его могут увидеть/сфотографировать);
 * - `secret` остаётся у браузера и не показывается никому — по нему браузер
 *   забирает готовый токен, поэтому перехвативший только QR токен не получит.
 *
 * `userId`/`approvedAt` заполняет телефон при подтверждении, `usedAt` —
 * в момент выдачи токена: код одноразовый.
 */
@Entity('qr_login_challenges')
export class QrLoginChallenge {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Index('UQ_qr_login_challenges_codeHash', { unique: true })
  @Column({ type: 'char', length: 64 })
  codeHash!: string;

  @Column({ type: 'char', length: 64 })
  secretHash!: string;

  @Column({ type: 'uuid', nullable: true })
  userId!: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  approvedAt!: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  usedAt!: Date | null;

  /** По этому полю чистим просроченные записи — отдельный индекс. */
  @Index('idx_qr_login_challenges_expires')
  @Column({ type: 'timestamptz' })
  expiresAt!: Date;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt!: Date;

  @ManyToOne(() => User, { onDelete: 'CASCADE', nullable: true })
  @JoinColumn({ name: 'userId', foreignKeyConstraintName: 'FK_qr_login_challenges_user' })
  user!: User | null;
}
