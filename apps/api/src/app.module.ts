import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { JwtModule } from '@nestjs/jwt';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from './modules/auth/auth.module.js';
import { ChatModule } from './modules/chat/chat.module.js';
import { CryptoModule } from './modules/crypto/crypto.module.js';
import { HealthModule } from './modules/health/health.module.js';
import { MessagesModule } from './modules/messages/messages.module.js';
import { RoomsModule } from './modules/rooms/rooms.module.js';
import { UsersModule } from './modules/users/users.module.js';
import { validateEnv } from './config/env.validation.js';

@Module({
  imports: [
    // ConfigModule идёт первым: остальные модули читают из него переменные окружения.
    ConfigModule.forRoot({
      isGlobal: true,
      validate: validateEnv,
    }),

    // Шина внутренних событий: удаление комнаты -> рассылка room:deleted по сокетам.
    EventEmitterModule.forRoot(),

    // Глобальный JWT-модуль: JwtService доступен и в auth, и в guard'ах, и в шлюзе.
    JwtModule.registerAsync({
      global: true,
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: config.get<string>('JWT_SECRET'),
        signOptions: { expiresIn: config.get<string>('JWT_EXPIRES_IN') ?? '1h' },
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
    RoomsModule,
    MessagesModule,
    ChatModule,
    CryptoModule,
    HealthModule,
  ],
})
export class AppModule {}
