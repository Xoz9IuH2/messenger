import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Message } from '../messages/message.entity.js';
import { UsersModule } from '../users/users.module.js';
import { ChatGateway } from '../chat/chat.gateway.js';
import { RoomMember } from './room-member.entity.js';
import { Room } from './room.entity.js';
import { RoomsController } from './rooms.controller.js';
import { RoomsService } from './rooms.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([Room, RoomMember, Message]), UsersModule],
  providers: [RoomsService, ChatGateway],
  controllers: [RoomsController],
  exports: [RoomsService],
})
export class RoomsModule {}
