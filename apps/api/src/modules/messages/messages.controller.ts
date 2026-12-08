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
  Query,
  UseGuards,
} from '@nestjs/common';
import type { AuthUser, Message, MessagePage } from '@messenger/shared';
import { CurrentUser } from '../../common/auth/current-user.decorator.js';
import { JwtAuthGuard } from '../../common/auth/jwt-auth.guard.js';
import { EditMessageDto, HistoryQueryDto } from './messages.dto.js';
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
