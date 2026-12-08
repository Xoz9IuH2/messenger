import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  UseGuards,
} from '@nestjs/common';
import type { AuthUser, UserPreview } from '@messenger/shared';
import { CurrentUser } from '../../common/auth/current-user.decorator.js';
import { JwtAuthGuard } from '../../common/auth/jwt-auth.guard.js';
import { SyncContactsDto } from './users.dto.js';
import { UsersService } from './users.service.js';

/**
 * Контакты аккаунта — синхронизация между устройствами.
 *
 * В отличие от `POST /users/contacts` (поиск по хэшам телефонов), здесь мы
 * храним уже найденных людей за аккаунтом: телефонная книга есть только у
 * телефона, а список контактов должен быть виден и в веб-версии.
 *
 *   GET  /contacts              -> UserPreview[]
 *   POST /contacts { userIds }  -> 204 (мержит, идемпотентно)
 */
@Controller('contacts')
@UseGuards(JwtAuthGuard)
export class ContactsController {
  constructor(private readonly usersService: UsersService) {}

  @Get()
  list(@CurrentUser() user: AuthUser): Promise<UserPreview[]> {
    return this.usersService.listContacts(user.id);
  }

  @Post()
  @HttpCode(HttpStatus.NO_CONTENT)
  async sync(@Body() body: SyncContactsDto, @CurrentUser() user: AuthUser): Promise<void> {
    await this.usersService.syncContacts(user.id, body.userIds);
  }
}
