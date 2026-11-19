import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  UseGuards,
} from '@nestjs/common';
import type { AuthUser } from '@messenger/shared';
import { CurrentUser } from '../../common/auth/current-user.decorator.js';
import { JwtAuthGuard } from '../../common/auth/jwt-auth.guard.js';
import { RegisterPushTokenDto, UnregisterPushTokenDto } from './push-tokens.dto.js';
import { PushTokensService, type PushTokenInfo } from './push-tokens.service.js';

/**
 * Привязка устройства к аккаунту.
 *
 * POST   /push-tokens  { token, platform } — зарегистрировать/перепривязать.
 * GET    /push-tokens                     — мои устройства (без сырых токенов).
 * DELETE /push-tokens  { token }          — снять только свой токен.
 *
 * Все методы идемпотентны: повторный вызов не создаёт дублей и не падает.
 */
@Controller('push-tokens')
@UseGuards(JwtAuthGuard)
export class PushTokensController {
  constructor(private readonly pushTokens: PushTokensService) {}

  @Post()
  @HttpCode(HttpStatus.NO_CONTENT)
  async register(@Body() body: RegisterPushTokenDto, @CurrentUser() user: AuthUser): Promise<void> {
    await this.pushTokens.register(user.id, body);
  }

  @Get()
  list(@CurrentUser() user: AuthUser): Promise<PushTokenInfo[]> {
    return this.pushTokens.listForUser(user.id);
  }

  @Delete()
  @HttpCode(HttpStatus.NO_CONTENT)
  async unregister(
    @Body() body: UnregisterPushTokenDto,
    @CurrentUser() user: AuthUser,
  ): Promise<void> {
    await this.pushTokens.unregister(user.id, body.token);
  }
}
