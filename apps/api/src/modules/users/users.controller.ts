import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import type { AuthUser, UserPreview, UserProfile } from '@messenger/shared';
import { CurrentUser } from '../../common/auth/current-user.decorator.js';
import { JwtAuthGuard } from '../../common/auth/jwt-auth.guard.js';
import {
  ContactsDto,
  DeleteAccountDto,
  SearchUsersQueryDto,
  SetAvatarDto,
  SetEmailDto,
  SetPhoneDto,
} from './users.dto.js';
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

  /**
   * GET /users/me — свой профиль.
   * Нужен клиенту, чтобы понять, задан ли телефон перед импортом контактов.
   * Наружу уходят только id, username, email и признак наличия телефона.
   */
  @Get('me')
  me(@CurrentUser() user: AuthUser): Promise<UserProfile> {
    return this.usersService.getProfile(user.id);
  }

  /**
   * PATCH /users/me/phone — задать свой телефон для импорта контактов.
   * Сервер сам нормализует и хэширует: открытый номер не хранится и не логируется.
   * 204 — чтобы наружу не утекал даже хэш.
   */
  @Patch('me/phone')
  @HttpCode(HttpStatus.NO_CONTENT)
  async setMyPhone(@Body() body: SetPhoneDto, @CurrentUser() user: AuthUser): Promise<void> {
    await this.usersService.setPhone(user.id, body.phone);
  }

  /**
   * DELETE /users/me { password } — удалить аккаунт.
   *
   * Требует пароль: удаление необратимо. Вместе с аккаунтом удаляются
   * сообщения, комнаты, токены устройств и контакты.
   */
  @Delete('me')
  @HttpCode(HttpStatus.NO_CONTENT)
  async deleteMe(
    @Body() body: DeleteAccountDto,
    @CurrentUser() user: AuthUser,
  ): Promise<void> {
    await this.usersService.deleteAccountWithPassword(user.id, body.password);
  }

  /** PATCH /users/me/avatar — установить или убрать аватар. */
  @Patch('me/avatar')
  setMyAvatar(
    @Body() body: SetAvatarDto,
    @CurrentUser() user: AuthUser,
  ): Promise<UserProfile> {
    return this.usersService.setAvatar(user.id, body.avatarUrl ?? null);
  }

  /**
   * PATCH /users/me/email — привязать или сменить почту.
   * Нужно для восстановления пароля: старые аккаунты создавались без email.
   * 204 и никакого тела: адрес не должен лишний раз светиться в ответах.
   */
  @Patch('me/email')
  @HttpCode(HttpStatus.NO_CONTENT)
  async setMyEmail(@Body() body: SetEmailDto, @CurrentUser() user: AuthUser): Promise<void> {
    await this.usersService.setEmail(user.id, body.email);
  }

  /**
   * POST /users/contacts — импорт телефонной книги.
   * Тело: { hashes: string[] } (sha256 в hex, до 1000 штук).
   * Возвращаем только зарегистрированных: [{ id, username }], без телефонов.
   * Сначала нужно задать свой телефон — иначе 400.
   */
  @Post('contacts')
  @HttpCode(HttpStatus.OK)
  // Перебор телефонной книги — дорогой запрос и попытка угадать чужие номера.
  // 10 запросов в минуту с одного IP; при превышении Nest вернёт 429.
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  findContacts(@Body() body: ContactsDto, @CurrentUser() user: AuthUser): Promise<UserPreview[]> {
    return this.usersService.findContactsByHashes(user.id, body.hashes);
  }
}
