import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { RoomsModule } from '../rooms/rooms.module.js';
import { UsersModule } from '../users/users.module.js';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { EmailService } from './email.service.js';
import { PasswordResetToken } from './password-reset-token.entity.js';
import { PasswordResetService } from './password-reset.service.js';

@Module({
  imports: [UsersModule, RoomsModule, TypeOrmModule.forFeature([PasswordResetToken])],
  providers: [AuthService, EmailService, PasswordResetService],
  controllers: [AuthController],
})
export class AuthModule {}
