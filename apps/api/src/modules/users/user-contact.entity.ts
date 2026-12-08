import {
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
} from 'typeorm';
import { User } from './user.entity.js';

/**
 * Контакт аккаунта: кого пользователь сохранил себе (например, найдя друзей
 * по телефонной книге на телефоне). Связь «многие ко многим» одной таблицей,
 * чтобы те же контакты были видны на всех устройствах, включая веб.
 *
 * Составной первичный ключ (ownerId, contactId) сам по себе не даёт дублей,
 * поэтому повторная синхронизация идемпотентна.
 */
@Entity('user_contacts')
@Index('idx_user_contacts_owner', ['ownerId'])
export class UserContact {
  @PrimaryColumn('uuid')
  ownerId!: string;

  @PrimaryColumn('uuid')
  contactId!: string;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt!: Date;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'ownerId', foreignKeyConstraintName: 'FK_user_contacts_owner' })
  owner!: User;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'contactId', foreignKeyConstraintName: 'FK_user_contacts_contact' })
  contact!: User;
}
