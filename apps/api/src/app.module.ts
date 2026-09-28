import { Module } from '@nestjs/common';
import { HealthController } from './health.controller.js';
import { AuthModule } from './modules/auth/auth.module.js';
import { ChatModule } from './modules/chat/chat.module.js';
import { CryptoModule } from './modules/crypto/crypto.module.js';
import { MessagesModule } from './modules/messages/messages.module.js';
import { RoomsModule } from './modules/rooms/rooms.module.js';
import { UsersModule } from './modules/users/users.module.js';

@Module({
  imports: [UsersModule, AuthModule, RoomsModule, MessagesModule, ChatModule, CryptoModule],
  controllers: [HealthController],
})
export class AppModule {}
