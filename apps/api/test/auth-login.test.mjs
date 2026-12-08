/**
 * Вход по имени пользователя и по email. БД не нужна: UsersService и JwtService
 * заменены заглушками, проверяем именно правило выбора пользователя по
 * идентификатору.
 *
 * Запуск: pnpm --filter @messenger/api test (перед этим pnpm build — тесты идут по dist).
 */
import 'reflect-metadata';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as bcrypt from 'bcryptjs';
import { AuthService } from '../dist/modules/auth/auth.service.js';

const PASSWORD = 'secret123';
const passwordHash = bcrypt.hashSync(PASSWORD, 4);

const ALICE = {
  id: 'user-alice',
  username: 'Alice',
  email: 'alice@example.com',
  passwordHash,
  tokenVersion: 2,
  createdAt: new Date('2026-01-01T00:00:00.000Z'),
};

/** Только те методы UsersService, которые вызывает AuthService.login. */
function createService(seed = [ALICE]) {
  const users = {
    async findByUsername(username) {
      const needle = String(username).trim().toLowerCase();
      return seed.find((user) => user.username.toLowerCase() === needle) ?? null;
    },
    async findByEmail(email) {
      const needle = String(email).trim().toLowerCase();
      return seed.find((user) => user.email?.toLowerCase() === needle) ?? null;
    },
  };
  const jwt = {
    async signAsync() {
      return 'signed-token';
    },
  };
  // В login roomsService не используется.
  const service = new AuthService(users, jwt, {});
  return { service };
}

const isUnauthorized = (error) => error?.getStatus?.() === 401;

test('вход по имени пользователя: профиль и токен', async () => {
  const { service } = createService();

  const res = await service.login('alice', PASSWORD);

  assert.equal(res.accessToken, 'signed-token');
  assert.equal(res.user.id, ALICE.id);
  assert.equal(res.user.username, 'Alice');
  assert.equal(res.user.createdAt, ALICE.createdAt.toISOString());
  assert.ok(!('email' in res.user), 'email не должен утекать в профиль');
});

test('вход по email: регистр не важен', async () => {
  const { service } = createService();

  const res = await service.login('ALICE@Example.com', PASSWORD);

  assert.equal(res.user.username, 'Alice');
  assert.equal(res.accessToken, 'signed-token');
});

test('неизвестный идентификатор (имя или email) -> 401', async () => {
  const { service } = createService();

  await assert.rejects(service.login('nobody', PASSWORD), isUnauthorized);
  await assert.rejects(service.login('nobody@example.com', PASSWORD), isUnauthorized);
});

test('неверный пароль -> 401 и без подсказки о причине', async () => {
  const { service } = createService();

  await assert.rejects(service.login('alice', 'wrong-password'), isUnauthorized);
  await assert.rejects(service.login('alice@example.com', 'wrong-password'), isUnauthorized);
});
