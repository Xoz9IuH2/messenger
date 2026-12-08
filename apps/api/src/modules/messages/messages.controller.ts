import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import type { AuthUser, Message, MessagePage } from '@messenger/shared';
import { CurrentUser } from '../../common/auth/current-user.decorator.js';
import { JwtAuthGuard } from '../../common/auth/jwt-auth.guard.js';
import {
  EditMessageDto,
  ForwardMessageDto,
  HistoryQueryDto,
  ReactionDto,
} from './messages.dto.js';
import { MessagesService } from './messages.service.js';

@Controller('rooms/:roomId/messages')
@UseGuards(JwtAuthGuard)
export class MessagesController {
  constructor(private readonly messagesService: MessagesService) {}

  /** История чата. Доступна только участникам этого чата. */
  @Get()
  history(
    @Param('roomId', ParseUUIDPipe) roomId: string,
    @Query() query: HistoryQueryDto,
    @CurrentUser() user: AuthUser,
  ): Promise<MessagePage> {
    return this.messagesService.findByRoom(roomId, user.id, {
      limit: query.limit,
      before: query.before,
    });
  }

  /** Изменить текст своего сообщения. */
  @Patch(':id')
  edit(
    @Param('roomId', ParseUUIDPipe) roomId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: EditMessageDto,
    @CurrentUser() user: AuthUser,
  ): Promise<Message> {
    return this.messagesService.edit(id, roomId, user.id, body.text);
  }

  /** Переслать сообщение в другой чат (нужно быть участником обоих). */
  @Post(':id/forward')
  forward(
    @Param('roomId', ParseUUIDPipe) roomId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: ForwardMessageDto,
    @CurrentUser() user: AuthUser,
  ): Promise<Message> {
    return this.messagesService.forward(id, roomId, body.toRoomId, user.id);
  }

  /** Поставить реакцию на сообщение. */
  @Post(':id/reactions')
  addReaction(
    @Param('roomId', ParseUUIDPipe) roomId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: ReactionDto,
    @CurrentUser() user: AuthUser,
  ): Promise<Message> {
    return this.messagesService.addReaction(id, roomId, user.id, body.emoji);
  }

  /** Снять свою реакцию. */
  @Delete(':id/reactions/:emoji')
  removeReaction(
    @Param('roomId', ParseUUIDPipe) roomId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('emoji') emoji: string,
    @CurrentUser() user: AuthUser,
  ): Promise<Message> {
    return this.messagesService.removeReaction(id, roomId, user.id, emoji);
  }

  /** Мягкое удаление сообщения: автором или владельцем чата. */
  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(
    @Param('roomId', ParseUUIDPipe) roomId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
  ): Promise<void> {
    await this.messagesService.remove(id, roomId, user.id);
  }
}
