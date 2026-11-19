import { Module } from '@nestjs/common';
import { MessagesModule } from '../messages/messages.module.js';
import { PushModule } from '../push/push.module.js';
import { RoomsModule } from '../rooms/rooms.module.js';
import { ChatGateway } from './chat.gateway.js';
import { PresenceService } from './presence.service.js';

@Module({
  imports: [RoomsModule, MessagesModule, PushModule],
  providers: [ChatGateway, PresenceService],
})
export class ChatModule {}
