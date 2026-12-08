import { Module } from '@nestjs/common';
import { MessageIndex } from './message-index.service.js';

@Module({
  providers: [MessageIndex],
  exports: [MessageIndex],
})
export class MessageIndexModule {}
