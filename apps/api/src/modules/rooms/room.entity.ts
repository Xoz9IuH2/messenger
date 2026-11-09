import { RoomType } from '@messenger/shared';
import {
  Column,
  CreateDateColumn,
  DeleteDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

/**
 * Чат. `general` — общая комната, `private` — личка. Они не смешиваются:
 * участники и правила доступа у них одни и те же, но смысл разный.
 */
@Entity('rooms')
@Index('idx_rooms_type', ['type'])
export class Room {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'enum', enum: Object.values(RoomType) })
  type!: RoomType;

  /** У общей комнаты — название, у лички — null. */
  @Column({ type: 'varchar', nullable: true })
  name!: string | null;

  /** Кто создал чат. У общей комнаты general — null. */
  @Column({ type: 'uuid', nullable: true })
  createdById!: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt!: Date;

  /**
   * Мягкое удаление: чат пропадает из всех списков, но записи в БД остаются.
   * Поле заложено сразу, как просили, — кнопки удаления в UI пока нет.
   */
  @DeleteDateColumn({ type: 'timestamptz', nullable: true })
  deletedAt!: Date | null;
}
