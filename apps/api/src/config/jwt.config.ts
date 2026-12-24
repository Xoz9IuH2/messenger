import type { ConfigService } from '@nestjs/config';
import type { JwtModuleOptions } from '@nestjs/jwt';

/**
 * Срок жизни access-токена по умолчанию — около 10 лет.
 *
 * Сессия должна «не выбивать» пользователя по времени: единственные штатные
 * поводы выйти — явный выход и смена пароля. Отзыв при этом остаётся
 * мгновенным: guard и WebSocket сверяют tokenVersion из БД, поэтому смена
 * пароля инвалидирует все ранее выданные токены, не дожидаясь их истечения.
 *
 * Значение можно переопределить переменной JWT_EXPIRES_IN (например, '12h',
 * '7d', '30d'), если нужен принудительный перелогин по времени.
 */
export const DEFAULT_JWT_EXPIRES_IN = '3650d';

/**
 * Опции глобального JwtModule. Вынесены отдельной функцией, чтобы их можно
 * было покрыть тестом (см. test/jwt-session.test.mjs) и держать одно место,
 * где задаётся срок жизни токена.
 */
export function buildJwtOptions(config: ConfigService): JwtModuleOptions {
  // Пустое/пробельное JWT_EXPIRES_IN трактуем как «не задано»: иначе
  // jsonwebtoken получит пустую строку и упадёт при подписи.
  const configured = config.get<string>('JWT_EXPIRES_IN')?.trim();

  return {
    secret: config.get<string>('JWT_SECRET'),
    signOptions: { expiresIn: configured || DEFAULT_JWT_EXPIRES_IN },
  };
}
