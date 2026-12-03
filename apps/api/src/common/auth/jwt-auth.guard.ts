import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { AuthUser } from '@messenger/shared';
import { UsersService } from '../../modules/users/users.service.js';

/**
 * Мини-описание запроса: нам нужны только заголовки и разобранный пользователь.
 * Так guard не зависит от типов express (в pnpm они не поднимаются в корень пакета).
 */
export interface RequestWithUser {
  headers: { authorization?: string };
  user?: AuthUser;
}

interface JwtPayload {
  sub: string;
  username: string;
  /**
   * Версия сессии. У токенов, выданных до появления поля, его нет —
   * считаем такие токены версией 0, чтобы выкатка не разлогинила всех.
   */
  tokenVersion?: number;
}

/**
 * Проверяет заголовок `Authorization: Bearer <token>`.
 * Кладёт пользователя в `request.user`, его читает `@CurrentUser()`.
 *
 * JwtModule зарегистрирован глобально в AppModule, поэтому JwtService
 * доступен в guard'е без явного import'а.
 *
 * Помимо подписи и срока, сверяем tokenVersion с базой: после сброса
 * пароля версия увеличивается, и все ранее выданные токены сразу
 * перестают действовать, а не «доживают» до истечения.
 */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly jwt: JwtService,
    private readonly users: UsersService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<RequestWithUser>();

    const token = this.extractToken(request);
    if (!token) {
      throw new UnauthorizedException('Нужен токен: Authorization: Bearer <token>');
    }

    let payload: JwtPayload;
    try {
      payload = await this.jwt.verifyAsync<JwtPayload>(token);
    } catch {
      // Не пишем, какой именно сбой: клиенту достаточно знать, что токен не годится.
      throw new UnauthorizedException('Токен невалиден или истёк');
    }

    // Проверка версии требует базы, поэтому делаем её после проверки подписи:
    // поддельный токен не должен стоить нам запроса в БД.
    const user = await this.users.findById(payload.sub);
    if (!user || (payload.tokenVersion ?? 0) !== user.tokenVersion) {
      throw new UnauthorizedException('Сессия устарела: войдите заново');
    }

    request.user = { id: user.id, username: user.username };
    return true;
  }

  private extractToken(request: RequestWithUser): string | null {
    const header = request.headers.authorization;
    if (!header) {
      return null;
    }
    const [type, value] = header.split(' ');
    if (type?.toLowerCase() !== 'bearer' || !value) {
      return null;
    }
    return value;
  }
}
