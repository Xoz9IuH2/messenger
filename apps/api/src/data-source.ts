import 'dotenv/config';
import { DataSource } from 'typeorm';
import { Message } from './modules/messages/message.entity.js';
import { RoomMember } from './modules/rooms/room-member.entity.js';
import { Room } from './modules/rooms/room.entity.js';
import { User } from './modules/users/user.entity.js';

/**
 * DataSource для CLI-миграций:
 *   pnpm --filter @messenger/api migration:generate src/migrations/НазваниеМиграции
 *   pnpm --filter @messenger/api migration:run
 *   pnpm --filter @messenger/api migration:revert
 *
 * `synchronize` здесь намеренно false: миграции — единственный способ менять
 * схему там, где synchronize запрещён (см. config/env.validation.ts).
 *
 * Новая entity? Добавьте её в `entities` ниже — иначе migration:generate её
 * не увидит, таблицу не создаст, и это вылезет только на чистой базе.
 *
 * Пути к миграциям заданы относительно apps/api, поэтому скрипты запускаются
 * оттуда же (так pnpm и делает, когда вы указываете --filter).
 */
if (!process.env.DATABASE_URL) {
  throw new Error('DATABASE_URL обязателен для миграций (см. apps/api/.env.example)');
}

export const AppDataSource = new DataSource({
  type: 'postgres',
  url: process.env.DATABASE_URL,
  entities: [User, Room, RoomMember, Message],
  migrations: ['src/migrations/*.ts'],
  synchronize: false,
  logging: process.env.DB_LOGGING === 'true',
});
