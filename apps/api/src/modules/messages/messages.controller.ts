import { Controller, Get, Param, ParseUUIDPipe, Query, UseGuards } from '@nestjs/common';
import type { AuthUser, MessagePage } from '@messenger/shared';
import { CurrentUser } from '../../common/auth/current-user.decorator.js';
import { JwtAuthGuard } from '../../common/auth/jwt-auth.guard.js';
import { MessagesService } from './messages.service.js';

@Controller('rooms/:roomId/messages')
@UseGuards(JwtAuthGuard)
export class MessagesController {
  constructor(private readonly messagesService: MessagesService) {}

  @Get()
  history(
    @Param('roomId', ParseUUIDPipe) roomId: string,
    @Query('limit') limit: string | undefined,
    @Query('before') before: string | undefined,
    @CurrentUser() user: AuthUser,
  ): MessagePage {
    return this.messagesService.findByRoom(roomId, user.id, {
      limit: limit ? Number(limit) : undefined,
      before,
    });
  }
}
