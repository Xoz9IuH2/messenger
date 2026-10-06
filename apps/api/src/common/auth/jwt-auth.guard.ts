import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { AuthUser } from '@messenger/shared';

/**
 * Мини-описание запроса: нам нужны только заголовки и разобранный пользователь.
 * Так guard не зависит от типов express (в pnpm они не поднимаются в корень пакета).
 */
export interface RequestWithUser {
  headers: { authorization?: string };
  user?: AuthUser;
}

/**
 * Проверяет заголовок `Authorization: Bearer <token>`.
 * Кладёт пользователя в `request.user`, его читает `@CurrentUser()`.
 *
 * JwtModule зарегистрирован глобально в AppModule, поэтому JwtService
 * доступен в guard'е без явного import'а.
 */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(private readonly jwt: JwtService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<RequestWithUser>();

    const token = this.extractToken(request);
    if (!token) {
      throw new UnauthorizedException('Нужен токен: Authorization: Bearer <token>');
    }

    try {
      const payload = await this.jwt.verifyAsync<{ sub: string; username: string }>(token);
      request.user = { id: payload.sub, username: payload.username };
    } catch {
      // Не пишем, какой именно сбой: клиенту достаточно знать, что токен не годится.
      throw new UnauthorizedException('Токен невалиден или истёк');
    }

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
