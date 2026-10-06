import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import type { AuthUser, UserPreview } from '@messenger/shared';
import { CurrentUser } from '../../common/auth/current-user.decorator.js';
import { JwtAuthGuard } from '../../common/auth/jwt-auth.guard.js';
import { SearchUsersQueryDto } from './users.dto.js';
import { UsersService } from './users.service.js';

/** Только под токеном: список людей и поиск нужны для входа в чат, а не публичные данные. */
@Controller('users')
@UseGuards(JwtAuthGuard)
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  /**
   * GET /users?q=al — поиск собеседника. Отдаём только id и username.
   * Найденного можно сразу передать в POST /rooms/direct.
   */
  @Get()
  search(
    @Query() query: SearchUsersQueryDto,
    @CurrentUser() user: AuthUser,
  ): Promise<UserPreview[]> {
    return this.usersService.search(query.q, user.id);
  }
}
