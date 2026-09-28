import { BadRequestException, Controller, Get, Query, UseGuards } from '@nestjs/common';
import { Limits, type AuthUser, type UserPreview } from '@messenger/shared';
import { CurrentUser } from '../../common/auth/current-user.decorator.js';
import { JwtAuthGuard } from '../../common/auth/jwt-auth.guard.js';
import { UsersService } from './users.service.js';

@Controller('users')
@UseGuards(JwtAuthGuard)
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get()
  search(@Query('q') q: string | undefined, @CurrentUser() user: AuthUser): UserPreview[] {
    const query = (q ?? '').trim();
    if (query.length < Limits.searchMinQuery) {
      throw new BadRequestException(`q должен быть минимум ${Limits.searchMinQuery} символа`);
    }
    return this.users.search(query, user.id, Limits.searchMaxResults).map((item) => ({
      id: item.id,
      username: item.username,
    }));
  }
}
