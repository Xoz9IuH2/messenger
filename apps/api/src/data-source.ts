import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { config as loadDotenv } from 'dotenv';
import { DataSource } from 'typeorm';
import { PasswordResetToken } from './modules/auth/password-reset-token.entity.js';
import { Attachment } from './modules/attachments/attachment.entity.js';
import { Message } from './modules/messages/message.entity.js';
import { MessageHidden } from './modules/messages/message-hidden.entity.js';
import { MessageReaction } from './modules/messages/message-reaction.entity.js';
import { PushToken } from './modules/push/push-token.entity.js';
import { RoomMember } from './modules/rooms/room-member.entity.js';
import { Room } from './modules/rooms/room.entity.js';
import { QrLoginChallenge } from './modules/auth/qr-login-challenge.entity.js';
import { User } from './modules/users/user.entity.js';
import { UserContact } from './modules/users/user-contact.entity.js';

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
// `dotenv/config` читает `.env` только из текущей папки. Скрипты pnpm --filter
// запускаются из apps/api, а `.env` на сервере лежит в корне репозитория.
// Поэтому сначала ищем корневой файл, затем локальный apps/api/.env и только
// потом `.env` в рабочей папке. Уже загруженные значения не перезаписываем.
const envFiles = [
  // src/data-source.ts и dist/data-source.js находятся на одной глубине от корня.
  resolve(__dirname, '../../../.env'),
  // apps/api/.env — запасной локальный файл, если корневого нет.
  resolve(__dirname, '../.env'),
  resolve(process.cwd(), '.env'),
];

for (const envFile of envFiles) {
  if (existsSync(envFile)) {
    loadDotenv({ path: envFile });
  }
}

if (!process.env.DATABASE_URL) {
  throw new Error(
    `DATABASE_URL обязателен для миграций (см. apps/api/.env.example). Искали .env: ${envFiles.join(', ')}`,
  );
}

export const AppDataSource = new DataSource({
  type: 'postgres',
  url: process.env.DATABASE_URL,
  entities: [
    User,
    Room,
    RoomMember,
    Message,
    MessageHidden,
    MessageReaction,
    Attachment,
    PushToken,
    PasswordResetToken,
    QrLoginChallenge,
    UserContact,
  ],
  migrations: ['src/migrations/*.ts'],
  synchronize: false,
  logging: process.env.DB_LOGGING === 'true',
});
