import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Attachment } from '../attachments/attachment.entity.js';
import { RoomsModule } from '../rooms/rooms.module.js';
import { UsersModule } from '../users/users.module.js';
import { MessageReaction } from './message-reaction.entity.js';
import { MessageHidden } from './message-hidden.entity.js';
import { Message } from './message.entity.js';
import { MessagesController } from './messages.controller.js';
import { SearchController } from './search.controller.js';
import { MessagesService } from './messages.service.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([Message, MessageHidden, MessageReaction, Attachment]),
    RoomsModule,
    UsersModule,
  ],
  providers: [MessagesService],
  controllers: [MessagesController, SearchController],
  exports: [MessagesService],
})
export class MessagesModule {}
