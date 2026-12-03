/**
 * Восемь юнит-тестов на восстановление пароля. БД и почта не нужны:
 * репозиторий, UsersService и EmailService заменены in-memory заглушками.
 * Проверяем именно правила безопасности, а не SQL.
 *
 * Запуск: pnpm --filter @messenger/api test
 * (перед этим должен быть выполнен pnpm build — тесты идут по dist).
 */
import 'reflect-metadata';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SESSIONS_REVOKED_EVENT } from '../dist/common/events.js';
import {
  PasswordResetService,
  hashToken,
} from '../dist/modules/auth/password-reset.service.js';

/** Минимум Repository API, который использует PasswordResetService. */
function createFakeTokenRepository(seed = []) {
  const rows = seed.map((row) => ({ ...row }));
  let nextId = 0;

  return {
    rows,
    create(values) {
      return {
        id: `reset-${++nextId}`,
        createdAt: new Date(),
        usedAt: null,
        ...values,
      };
    },
    async save(row) {
      const existing = rows.find((candidate) => candidate.id === row.id);
      if (existing) {
        Object.assign(existing, row);
        return existing;
      }
      rows.push(row);
      return row;
    },
    async findOneBy(where) {
      return rows.find((row) => matches(row, where)) ?? null;
    },
    async findBy(where) {
      return rows.filter((row) => matches(row, where));
    },
    async update(criteria, patch) {
      const affected = rows.filter((row) => matches(row, criteria));
      for (const row of affected) {
        Object.assign(row, patch);
      }
      return { affected: affected.length };
    },
  };
}

/**
 * Сравнение строки с критериями TypeORM. Для usedAt: IsNull() оператор
 * приходит объектом FindOperator с внутренним `_type`.
 */
function matches(row, where) {
  return Object.entries(where).every(([key, value]) => {
    if (value && typeof value === 'object' && '_type' in value) {
      if (value._type === 'isNull') {
        return row[key] === null || row[key] === undefined;
      }
    }
    return row[key] === value;
  });
}

/** Только те методы UsersService, которые вызывает PasswordResetService. */
function createFakeUsers(seed = []) {
  const users = seed.map((user) => ({ tokenVersion: 0, ...user }));
  const changed = [];

  return {
    users,
    changed,
    async findByEmail(email) {
      const needle = String(email).trim().toLowerCase();
      return users.find((user) => user.email?.toLowerCase() === needle) ?? null;
    },
    async findById(id) {
      return users.find((user) => user.id === id) ?? null;
    },
    async changePassword(userId, passwordHash) {
      const user = users.find((candidate) => candidate.id === userId);
      if (!user) {
        throw new Error('нет пользователя');
      }
      user.passwordHash = passwordHash;
      user.tokenVersion += 1;
      changed.push({ userId, passwordHash, tokenVersion: user.tokenVersion });
    },
  };
}

function createFakeEmail() {
  const sent = [];
  return {
    sent,
    async sendPasswordReset(to, username, token, ttlMinutes) {
      sent.push({ to, username, token, ttlMinutes });
      return { sent: true, skipped: false };
    },
  };
}

function createConfig(values = {}) {
  return {
    get(key) {
      return values[key];
    },
  };
}

function createFakeEvents() {
  const emitted = [];
  return {
    emitted,
    emit(name, payload) {
      emitted.push({ name, payload });
    },
  };
}

function createService(tokenSeed = [], userSeed = [], configValues = {}) {
  const tokens = createFakeTokenRepository(tokenSeed);
  const users = createFakeUsers(userSeed);
  const email = createFakeEmail();
  const events = createFakeEvents();
  const service = new PasswordResetService(
    tokens,
    users,
    email,
    events,
    createConfig(configValues),
  );
  return { service, tokens, users, email, events };
}

const ALICE = { id: 'user-alice', username: 'alice', email: 'alice@example.com' };
const BOB = { id: 'user-bob', username: 'bob', email: null };

test('неизвестный email: 204-поведение без письма и без токена', async () => {
  const { service, tokens, email } = createService([], [ALICE, BOB]);

  await service.request('nobody@example.com');

  assert.equal(tokens.rows.length, 0);
  assert.equal(email.sent.length, 0);
});

test('известный email: сохраняется только хэш, письмо уходит с сырым токеном', async () => {
  const { service, tokens, email } = createService([], [ALICE]);

  await service.request('Alice@Example.com');

  assert.equal(tokens.rows.length, 1);
  const row = tokens.rows[0];
  assert.equal(row.userId, ALICE.id);
  assert.equal(row.tokenHash.length, 64);
  assert.match(row.tokenHash, /^[0-9a-f]{64}$/);
  assert.equal(row.usedAt, null);
  assert.ok(row.expiresAt.getTime() > Date.now());
  assert.equal(email.sent.length, 1);
  assert.equal(email.sent[0].to, ALICE.email);
  assert.equal(email.sent[0].username, ALICE.username);
  assert.notEqual(email.sent[0].token, row.tokenHash);
  assert.equal(hashToken(email.sent[0].token), row.tokenHash);
  assert.equal(email.sent[0].ttlMinutes, 30);
});

test('новый запрос гасит предыдущие активные токены', async () => {
  const { service, tokens, email } = createService([], [ALICE]);
  await service.request(ALICE.email);
  const firstToken = email.sent[0].token;

  await service.request(ALICE.email);

  assert.equal(tokens.rows.length, 2);
  assert.ok(tokens.rows[0].usedAt instanceof Date, 'старый токен должен быть погашен');
  assert.equal(tokens.rows[1].usedAt, null, 'новый токен должен остаться активным');
  // Первый токен уже нельзя применить.
  await assert.rejects(
    service.reset(firstToken, 'new-secret-123'),
    (error) => error?.getStatus?.() === 400,
  );
});

test('валидный токен меняет пароль и отзывает старые сессии', async () => {
  const { service, tokens, users, email, events } = createService([], [ALICE]);
  await service.request(ALICE.email);
  const rawToken = email.sent[0].token;

  await service.reset(rawToken, 'new-secret-123');

  assert.equal(users.changed.length, 1);
  assert.equal(users.changed[0].userId, ALICE.id);
  assert.equal(users.users[0].tokenVersion, 1);
  assert.ok(tokens.rows.every((row) => row.usedAt instanceof Date));
  assert.deepEqual(events.emitted, [
    { name: SESSIONS_REVOKED_EVENT, payload: { userId: ALICE.id } },
  ]);
});

test('токен одноразовый: повторный сброс тем же токеном -> 400', async () => {
  const { service, users, email } = createService([], [ALICE]);
  await service.request(ALICE.email);
  const rawToken = email.sent[0].token;

  await service.reset(rawToken, 'new-secret-123');
  await assert.rejects(
    service.reset(rawToken, 'other-secret-456'),
    (error) => error?.getStatus?.() === 400,
  );
  assert.equal(users.changed.length, 1, 'пароль не должен меняться второй раз');
});

test('параллельные запросы с одним токеном: применяется только один', async () => {
  const { service, users, email } = createService([], [ALICE]);
  await service.request(ALICE.email);
  const rawToken = email.sent[0].token;

  const results = await Promise.allSettled([
    service.reset(rawToken, 'new-secret-123'),
    service.reset(rawToken, 'other-secret-456'),
  ]);
  const fulfilled = results.filter((result) => result.status === 'fulfilled');
  const rejected = results.filter((result) => result.status === 'rejected');

  assert.equal(fulfilled.length, 1);
  assert.equal(rejected.length, 1);
  assert.equal(rejected[0].reason?.getStatus?.(), 400);
  assert.equal(users.changed.length, 1, 'пароль меняется ровно один раз');
});

test('истёкший токен -> 400 и пароль не меняется', async () => {
  const rawToken = 'expired-token-value';
  const { service, tokens, users } = createService(
    [
      {
        id: 'reset-expired',
        userId: ALICE.id,
        tokenHash: hashToken(rawToken),
        expiresAt: new Date(Date.now() - 1000),
        usedAt: null,
        createdAt: new Date(Date.now() - 60_000),
      },
    ],
    [ALICE],
  );

  await assert.rejects(
    service.reset(rawToken, 'new-secret-123'),
    (error) => error?.getStatus?.() === 400,
  );
  assert.equal(users.changed.length, 0);
  assert.equal(tokens.rows[0].usedAt, null);
});

test('несуществующий токен -> 400 без изменения пароля', async () => {
  const { service, users, events } = createService([], [ALICE]);

  await assert.rejects(
    service.reset('token-that-was-never-issued', 'new-secret-123'),
    (error) => error?.getStatus?.() === 400,
  );
  assert.equal(users.changed.length, 0);
  assert.equal(events.emitted.length, 0);
});

test('TTL берётся из PASSWORD_RESET_TTL_MINUTES', async () => {
  const { service, email } = createService([], [ALICE], {
    PASSWORD_RESET_TTL_MINUTES: '15',
  });

  await service.request(ALICE.email);

  assert.equal(email.sent[0].ttlMinutes, 15);
});
