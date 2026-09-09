import { Module } from '@nestjs/common';
import { ChatModule } from './modules/chat/chat.module.js';

@Module({
  imports: [ChatModule],
})
export class AppModule {}
