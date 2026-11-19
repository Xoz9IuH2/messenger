import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { PushSenderService } from './push-sender.service.js';
import { PushToken } from './push-token.entity.js';
import { PushTokensController } from './push-tokens.controller.js';
import { PushTokensService } from './push-tokens.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([PushToken])],
  controllers: [PushTokensController],
  providers: [PushTokensService, PushSenderService],
  exports: [PushTokensService, PushSenderService],
})
export class PushModule {}
