import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';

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

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt!: Date;
}
