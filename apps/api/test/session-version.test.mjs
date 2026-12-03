/**
 * JwtAuthGuard сверяет tokenVersion с базой: после сброса пароля старые
 * access-токены должны отклоняться, хотя подпись и срок ещё валидны.
 * JWT и UsersService заменены заглушками — БД не нужна.
 *
 * Запуск: pnpm --filter @messenger/api test (после pnpm build).
 */
import 'reflect-metadata';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { JwtAuthGuard } from '../dist/common/auth/jwt-auth.guard.js';

function createGuard({ payload, user, verifyError } = {}) {
  const jwt = {
    async verifyAsync() {
      if (verifyError) {
        throw verifyError;
      }
      return payload;
    },
  };
  const users = {
    async findById(id) {
      return user && user.id === id ? user : null;
    },
  };
  return new JwtAuthGuard(jwt, users);
}

function createContext(authorization = 'Bearer test-token') {
  const request = { headers: authorization ? { authorization } : {} };
  const context = {
    switchToHttp: () => ({ getRequest: () => request }),
  };
  return { context, request };
}

function isUnauthorized(error) {
  return error?.getStatus?.() === 401;
}

test('актуальная версия сессии: запрос проходит, пользователь в request', async () => {
  const guard = createGuard({
    payload: { sub: 'user-1', username: 'alice', tokenVersion: 0 },
    user: { id: 'user-1', username: 'alice', tokenVersion: 0 },
  });
  const { context, request } = createContext();

  assert.equal(await guard.canActivate(context), true);
  assert.deepEqual(request.user, { id: 'user-1', username: 'alice' });
});

test('старый токен после сброса пароля: 401, хотя подпись валидна', async () => {
  const guard = createGuard({
    payload: { sub: 'user-1', username: 'alice', tokenVersion: 0 },
    user: { id: 'user-1', username: 'alice', tokenVersion: 1 },
  });

  await assert.rejects(guard.canActivate(createContext().context), isUnauthorized);
});

test('токен без tokenVersion (выдан до выкатки) работает при версии 0', async () => {
  const guard = createGuard({
    payload: { sub: 'user-1', username: 'alice' },
    user: { id: 'user-1', username: 'alice', tokenVersion: 0 },
  });

  assert.equal(await guard.canActivate(createContext().context), true);
});

test('пользователь удалён: 401', async () => {
  const guard = createGuard({
    payload: { sub: 'user-1', username: 'alice', tokenVersion: 0 },
    user: null,
  });

  await assert.rejects(guard.canActivate(createContext().context), isUnauthorized);
});

test('невалидная подпись: 401 и запрос в БД не уходит', async () => {
  let lookups = 0;
  const guard = createGuard({ verifyError: new Error('bad signature') });
  guard.users = {
    async findById() {
      lookups += 1;
      return null;
    },
  };

  await assert.rejects(guard.canActivate(createContext().context), isUnauthorized);
  assert.equal(lookups, 0);
});

test('нет заголовка Authorization: 401', async () => {
  const guard = createGuard();

  await assert.rejects(guard.canActivate(createContext(null).context), isUnauthorized);
});
