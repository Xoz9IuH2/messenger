import { createParamDecorator, ExecutionContext, UnauthorizedException } from '@nestjs/common';
import type { AuthUser } from '@messenger/shared';
import type { RequestWithUser } from './jwt-auth.guard.js';

/**
 * Достаёт пользователя, которого положил в request JwtAuthGuard.
 *
 * @CurrentUser() user: AuthUser
 */
export const CurrentUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext): AuthUser => {
    const request = context.switchToHttp().getRequest<RequestWithUser>();
    if (!request.user) {
      // Значит контроллер забыл @UseGuards(JwtAuthGuard).
      throw new UnauthorizedException('Пользователь не авторизован');
    }
    return request.user;
  },
);
