/**
 * Сессия должна «не выбивать» пользователя по времени: по умолчанию access-токен
 * живёт около 10 лет, а отзыв остаётся мгновенным через tokenVersion в БД.
 * Здесь проверяем именно срок жизни токена, который строит JwtModule.
 *
 * Запуск: pnpm --filter @messenger/api test (перед этим pnpm build — тесты идут по dist).
 */
import 'reflect-metadata';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { JwtService } from '@nestjs/jwt';
import {
  buildJwtOptions,
  DEFAULT_JWT_EXPIRES_IN,
} from '../dist/config/jwt.config.js';

/** Минимальная заглушка ConfigService: только get(). */
function fakeConfig(values) {
  return { get: (key) => values[key] };
}

test('без JWT_EXPIRES_IN срок жизни — долгий (по умолчанию)', () => {
  const options = buildJwtOptions(fakeConfig({ JWT_SECRET: 'x'.repeat(32) }));

  assert.equal(options.signOptions.expiresIn, DEFAULT_JWT_EXPIRES_IN);
});

test('пустой JWT_EXPIRES_IN тоже даёт срок по умолчанию, а не пустую строку', () => {
  const options = buildJwtOptions(
    fakeConfig({ JWT_SECRET: 'x'.repeat(32), JWT_EXPIRES_IN: '   ' }),
  );

  assert.equal(options.signOptions.expiresIn, DEFAULT_JWT_EXPIRES_IN);
});

test('JWT_EXPIRES_IN переопределяет срок', () => {
  const options = buildJwtOptions(
    fakeConfig({ JWT_SECRET: 'x'.repeat(32), JWT_EXPIRES_IN: '12h' }),
  );

  assert.equal(options.signOptions.expiresIn, '12h');
});

test('подписанный токен реально долгоживущий: exp через годы', () => {
  const options = buildJwtOptions(fakeConfig({ JWT_SECRET: 'x'.repeat(32) }));
  const jwt = new JwtService(options);

  const payload = jwt.decode(jwt.sign({ sub: 'user-1', tokenVersion: 0 }));
  const lifetimeYears = (payload.exp - payload.iat) / (365 * 24 * 60 * 60);

  assert.ok(
    lifetimeYears > 9,
    `ожидали срок больше 9 лет, получили ${lifetimeYears}`,
  );
});
