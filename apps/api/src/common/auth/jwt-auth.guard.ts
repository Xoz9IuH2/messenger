import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { AuthUser } from '@messenger/shared';

export interface RequestWithUser {
  headers: { authorization?: string };
  user?: AuthUser;
}

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(private readonly jwt: JwtService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<RequestWithUser>();
    const header = request.headers.authorization;
    const [type, value] = header?.split(' ') ?? [];
    if (type?.toLowerCase() !== 'bearer' || !value) {
      throw new UnauthorizedException('Нужен токен: Authorization: Bearer <token>');
    }
    try {
      const payload = await this.jwt.verifyAsync<{ sub: string; username: string }>(value);
      request.user = { id: payload.sub, username: payload.username };
    } catch {
      throw new UnauthorizedException('Токен невалиден или истёк');
    }
    return true;
  }
}
