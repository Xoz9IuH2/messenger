import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

@Entity('users')
export class User {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  /** Username в том виде, как его ввёл человек: храним как есть, с регистром. */
  @Column({ unique: true })
  username!: string;

  /**
   * Тот же username, но в нижнем регистре. Только по нему ищем и сравниваем,
   * поэтому `Alice` и `alice` — один и тот же человек (уникальный индекс).
   */
  @Column({ unique: true })
  usernameLower!: string;

  @Column()
  passwordHash!: string;

  /**
   * sha256 от `v1:<соль>:<нормализованный номер>` в hex.
   * Открытый номер не хранится нигде. NULL — телефон ещё не задан.
   * UNIQUE допускает много NULL, поэтому индекс не мешает пользователям
   * без телефона.
   */
  @Index('UQ_users_phoneHash', { unique: true })
  @Column({ type: 'varchar', nullable: true })
  phoneHash!: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt!: Date;
}
