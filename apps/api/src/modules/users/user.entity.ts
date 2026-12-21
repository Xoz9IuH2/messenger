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

  /** Относительный URL аватара (`/uploads/...`) или NULL — тогда инициалы. */
  @Column({ type: 'varchar', length: 255, nullable: true })
  avatarUrl!: string | null;

  /**
   * Email в том виде, как его ввёл пользователь. NULL — email ещё не привязан,
   * поэтому старые аккаунты продолжают работать после миграции.
   */
  @Column({ type: 'varchar', length: 254, nullable: true })
  email!: string | null;

  /** Email в нижнем регистре: по нему ищем и проверяем уникальность. */
  @Index('UQ_users_emailLower', { unique: true })
  @Column({ type: 'varchar', length: 254, nullable: true })
  emailLower!: string | null;

  /**
   * Версия сессии. Входит в JWT и проверяется в guard'е и в WebSocket.
   * После сброса пароля версия увеличивается — все старые токены сразу
   * перестают действовать, а не «доживают» до истечения срока.
   */
  @Column({ type: 'integer', default: 0 })
  tokenVersion!: number;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt!: Date;
}
