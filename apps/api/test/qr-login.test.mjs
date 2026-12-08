/**
 * Юнит-тесты входа по QR-коду. БД, JWT и сеть не нужны: репозиторий,
 * UsersService и AuthService заменены in-memory заглушками.
 * Проверяем правила безопасности, а не SQL.
 *
 * Запуск: pnpm --filter @messenger/api test
 * (перед этим должен быть выполнен pnpm build — тесты идут по dist).
 */
import 'reflect-metadata';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { QrLoginService } from '../dist/modules/auth/qr-login.service.js';
import { hashToken } from '../dist/modules/auth/password-reset.service.js';

/** Оператор сравнения TypeORM (IsNull / LessThanOrEqual) приходит FindOperator. */
function matches(row, where) {
  return Object.entries(where).every(([key, value]) => {
    if (value && typeof value === 'object' && '_type' in value) {
      if (value._type === 'isNull') {
        return row[key] === null || row[key] === undefined;
      }
      if (value._type === 'lessThanOrEqual') {
        return row[key].getTime() <= value._value.getTime();
      }
    }
    return row[key] === value;
  });
}

/** Минимум Repository API, который использует QrLoginService. */
function createFakeChallengeRepository() {
  const rows = [];
  let nextId = 0;

  return {
    rows,
    create(values) {
      return { id: `qr-${++nextId}`, createdAt: new Date(), ...values };
    },
    async save(row) {
      rows.push(row);
      return row;
    },
    async findOneBy(where) {
      return rows.find((row) => matches(row, where)) ?? null;
    },
    async update(criteria, patch) {
      const affected = rows.filter((row) => matches(row, criteria));
      for (const row of affected) {
        Object.assign(row, patch);
      }
      return { affected: affected.length };
    },
    async delete(criteria) {
      const doomed = rows.filter((row) => matches(row, criteria));
      for (const row of doomed) {
        rows.splice(rows.indexOf(row), 1);
      }
      return { affected: doomed.length };
    },
  };
}

function createFakeUsers(seed = []) {
  const users = seed.map((user) => ({ ...user }));
  return {
    users,
    async findById(id) {
      return users.find((user) => user.id === id) ?? null;
    },
  };
}

function createFakeAuth() {
  const issued = [];
  return {
    issued,
    async issueSession(user) {
      const session = {
        accessToken: `token-for-${user.id}`,
        user: { id: user.id, username: user.username, createdAt: user.createdAt.toISOString() },
      };
      issued.push(session);
      return session;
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

const ALICE = {
  id: 'user-alice',
  username: 'alice',
  tokenVersion: 0,
  createdAt: new Date('2024-01-01T00:00:00.000Z'),
};

function createService(configValues = {}) {
  const challenges = createFakeChallengeRepository();
  const users = createFakeUsers([ALICE]);
  const auth = createFakeAuth();
  const service = new QrLoginService(challenges, users, auth, createConfig(configValues));
  return { service, challenges, users, auth };
}

test('create сохраняет только хэши code/secret и возвращает их владельцу', async () => {
  const { service, challenges } = createService();

  const started = await service.create();

  assert.equal(challenges.rows.length, 1);
  const row = challenges.rows[0];
  assert.equal(row.codeHash, hashToken(started.code));
  assert.equal(row.secretHash, hashToken(started.secret));
  assert.notEqual(started.code, started.secret);
  assert.equal(row.userId, null);
  assert.equal(row.approvedAt, null);
  assert.equal(row.usedAt, null);
  assert.ok(new Date(started.expiresAt).getTime() > Date.now());
});

test('до подтверждения статус pending', async () => {
  const { service } = createService();
  const started = await service.create();

  const status = await service.status(started.code, started.secret);

  assert.deepEqual(status, { status: 'pending' });
});

test('чужой secret не даёт токен: статус expired', async () => {
  const { service } = createService();
  const started = await service.create();

  const status = await service.status(started.code, 'x'.repeat(32));

  assert.deepEqual(status, { status: 'expired' });
});

test('approve несуществующего кода -> 400', async () => {
  const { service } = createService();

  await assert.rejects(
    service.approve('deadbeefdeadbeefdeadbeef', ALICE.id),
    (error) => error?.getStatus?.() === 400,
  );
});

test('полный сценарий: approve -> confirmed с токеном, затем одноразово expired', async () => {
  const { service, auth } = createService();
  const started = await service.create();

  await service.approve(started.code, ALICE.id);
  const confirmed = await service.status(started.code, started.secret);

  assert.equal(confirmed.status, 'confirmed');
  assert.equal(confirmed.accessToken, `token-for-${ALICE.id}`);
  assert.equal(confirmed.user.username, ALICE.username);
  assert.equal(auth.issued.length, 1);

  // Второй раз код уже не работает.
  const reused = await service.status(started.code, started.secret);
  assert.deepEqual(reused, { status: 'expired' });
});

test('повторное подтверждение идемпотентно и не перепривязывает пользователя', async () => {
  const { service, challenges } = createService();
  const started = await service.create();

  await service.approve(started.code, ALICE.id);
  await service.approve(started.code, 'user-someone-else');

  const row = challenges.rows[0];
  assert.equal(row.userId, ALICE.id, 'первый подтвердивший остаётся владельцем');
});

test('истёкший код: approve -> 400, статус expired', async () => {
  const { service, challenges } = createService();
  const started = await service.create();
  // Просрочим вручную.
  challenges.rows[0].expiresAt = new Date(Date.now() - 1000);

  await assert.rejects(
    service.approve(started.code, ALICE.id),
    (error) => error?.getStatus?.() === 400,
  );
  const status = await service.status(started.code, started.secret);
  assert.deepEqual(status, { status: 'expired' });
});

test('просроченные записи вычищаются при создании нового запроса', async () => {
  const { service, challenges } = createService();
  const stale = await service.create();
  challenges.rows[0].expiresAt = new Date(Date.now() - 1000);

  const fresh = await service.create();

  assert.equal(challenges.rows.length, 1, 'старая запись удалена, новая добавлена');
  assert.equal(challenges.rows[0].codeHash, hashToken(fresh.code));
  assert.notEqual(challenges.rows[0].codeHash, hashToken(stale.code));
});

test('TTL берётся из QR_LOGIN_TTL_SECONDS', async () => {
  const { service } = createService({ QR_LOGIN_TTL_SECONDS: '60' });
  const started = await service.create();

  const ttlMs = new Date(started.expiresAt).getTime() - Date.now();
  assert.ok(ttlMs > 55_000 && ttlMs <= 60_000, `ttl=${ttlMs}`);
});
