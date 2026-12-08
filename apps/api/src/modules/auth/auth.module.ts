import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { RoomsModule } from '../rooms/rooms.module.js';
import { UsersModule } from '../users/users.module.js';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { EmailService } from './email.service.js';
import { PasswordResetToken } from './password-reset-token.entity.js';
import { PasswordResetService } from './password-reset.service.js';
import { QrLoginChallenge } from './qr-login-challenge.entity.js';
import { QrLoginService } from './qr-login.service.js';

@Module({
  imports: [
    UsersModule,
    RoomsModule,
    TypeOrmModule.forFeature([PasswordResetToken, QrLoginChallenge]),
  ],
  // QrLoginService зависит от AuthService (выдаёт сессию) — AuthService объявлен
  // в этом же модуле, поэтому дополнительных экспортов не нужно.
  providers: [AuthService, EmailService, PasswordResetService, QrLoginService],
  controllers: [AuthController],
})
export class AuthModule {}
