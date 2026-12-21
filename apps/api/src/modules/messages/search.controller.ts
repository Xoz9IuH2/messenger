import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import type { AuthUser, Message } from '@messenger/shared';
import { CurrentUser } from '../../common/auth/current-user.decorator.js';
import { JwtAuthGuard } from '../../common/auth/jwt-auth.guard.js';
import { SearchMessagesQueryDto } from './messages.dto.js';
import { MessagesService } from './messages.service.js';

/**
 * Поиск по сообщениям во всех чатах пользователя. Отдельный контроллер, потому
 * что путь `messages/search` не привязан к конкретной комнате.
 */
@Controller('messages')
@UseGuards(JwtAuthGuard)
export class SearchController {
  constructor(private readonly messagesService: MessagesService) {}

  @Get('search')
  search(
    @Query() query: SearchMessagesQueryDto,
    @CurrentUser() user: AuthUser,
  ): Promise<Message[]> {
    return this.messagesService.search(
      user.id,
      query.q ?? '',
      query.limit,
      query.filter,
    );
  }
}
