import { resolve } from 'node:path';
import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { JwtModule } from '@nestjs/jwt';
import { ThrottlerModule } from '@nestjs/throttler';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from './modules/auth/auth.module.js';
import { AttachmentsModule } from './modules/attachments/attachments.module.js';
import { ChatModule } from './modules/chat/chat.module.js';
import { CryptoModule } from './modules/crypto/crypto.module.js';
import { HealthModule } from './modules/health/health.module.js';
import { MessagesModule } from './modules/messages/messages.module.js';
import { PushModule } from './modules/push/push.module.js';
import { RoomsModule } from './modules/rooms/rooms.module.js';
import { UsersModule } from './modules/users/users.module.js';
import { validateEnv } from './config/env.validation.js';

@Module({
  imports: [
    // ConfigModule идёт первым: остальные модули читают из него переменные окружения.
    ConfigModule.forRoot({
      isGlobal: true,
      // .env в проде лежит в корне репозитория, а pnpm запускает API из apps/api.
      // Первый существующий файл имеет приоритет; локальный apps/api/.env — запасной.
      envFilePath: [
        resolve(__dirname, '../../../.env'),
        resolve(__dirname, '../.env'),
        '.env',
      ],
      validate: validateEnv,
    }),

    // Rate-limit по умолчанию: 10 запросов в минуту с одного IP.
    // Глобально guard не включаем — ограничиваем только точечные эндпоинты
    // через @UseGuards(ThrottlerGuard), чтобы не ломать сокеты и healthcheck.
    ThrottlerModule.forRoot([
    {
      ttl: 60_000,
      limit: 10,
      // Локальные вызовы (healthcheck, смоук, тесты) лимит не трогает:
      // иначе несколько прогонов подряд получают 429 на пустом месте.
      skipIf: (context) => {
        const request = context.switchToHttp().getRequest();
        const ip = request.ip ?? request.socket?.remoteAddress ?? '';
        return (
          ip === '127.0.0.1' ||
          ip === '::1' ||
          ip === '::ffff:127.0.0.1'
        );
      },
    },
  ]),

    // Шина внутренних событий: удаление комнаты -> рассылка room:deleted по сокетам.
    EventEmitterModule.forRoot(),

    // Глобальный JWT-модуль: JwtService доступен и в auth, и в guard'ах, и в шлюзе.
    JwtModule.registerAsync({
      global: true,
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: config.get<string>('JWT_SECRET'),
        // Долгий срок: пользователя не должно выкидывать из сессии каждый час.
        // Отзыв всё равно мгновенный при смене пароля — через tokenVersion в БД.
        // Переопределяется переменной JWT_EXPIRES_IN (например, '7d', '12h').
        signOptions: { expiresIn: config.get<string>('JWT_EXPIRES_IN') ?? '30d' },
      }),
    }),

    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        type: 'postgres',
        url: config.get<string>('DATABASE_URL'),
        // Схему синхронизируем только на своей машине (DB_SYNCHRONIZE в .env).
        // В проде — миграции: pnpm --filter @messenger/api migration:run
        synchronize: config.get<string>('DB_SYNCHRONIZE') === 'true',
        autoLoadEntities: true,
        logging: config.get<string>('DB_LOGGING') === 'true',
      }),
    }),

    UsersModule,
    AuthModule,
    AttachmentsModule,
    RoomsModule,
    MessagesModule,
    ChatModule,
    CryptoModule,
    PushModule,
    HealthModule,
  ],
})
export class AppModule {}
