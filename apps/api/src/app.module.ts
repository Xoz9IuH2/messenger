import { Module } from '@nestjs/common';
import { HealthController } from './health.controller.js';
import { ChatModule } from './modules/chat/chat.module.js';
import { CryptoModule } from './modules/crypto/crypto.module.js';

@Module({
  imports: [ChatModule, CryptoModule],
  controllers: [HealthController],
})
export class AppModule {}
