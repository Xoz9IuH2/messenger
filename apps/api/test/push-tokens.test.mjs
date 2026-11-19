/**
 * Шесть юнит-тестов на правила push-токенов. БД и Firebase не нужны:
 * репозиторий заменён in-memory заглушкой, поэтому тесты быстрые и
 * проверяют именно логику перепривязки, а не SQL.
 *
 * Запуск: pnpm --filter @messenger/api test
 * (перед этим должен быть выполнен pnpm build — тесты идут по dist).
 */
import 'reflect-metadata';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PushSenderService } from '../dist/modules/push/push-sender.service.js';
import { PushTokensService } from '../dist/modules/push/push-tokens.service.js';

function matches(row, where) {
  return Object.entries(where).every(([key, value]) => row[key] === value);
}

/** Минимум Repository API, который использует PushTokensService. */
function createFakeRepository(seed = []) {
  const rows = seed.map((row) => ({ ...row }));
  let nextId = 0;

  return {
    rows,
    create(values) {
      return {
        id: `push-${++nextId}`,
        createdAt: new Date(),
        updatedAt: new Date(),
        ...values,
      };
    },
    async findOneBy(where) {
      return rows.find((row) => matches(row, where)) ?? null;
    },
    async findBy(where) {
      return rows.filter((row) => matches(row, where));
    },
    async save(row) {
      const index = rows.findIndex((existing) => existing.id === row.id);
      if (index === -1) {
        rows.push(row);
      } else {
        rows[index] = row;
      }
      row.updatedAt = new Date();
      return row;
    },
    async delete(where) {
      const before = rows.length;
      for (let index = rows.length - 1; index >= 0; index -= 1) {
        if (matches(rows[index], where)) {
          rows.splice(index, 1);
        }
      }
      return { affected: before - rows.length };
    },
  };
}

function setup() {
  const repository = createFakeRepository();
  return { repository, tokens: new PushTokensService(repository) };
}

test('1. новый токен сохраняется за текущим пользователем', async () => {
  const { repository, tokens } = setup();

  const info = await tokens.register('alice-id', {
    token: 'device-token-alice-0001',
    platform: 'android',
  });

  assert.equal(repository.rows.length, 1);
  assert.equal(repository.rows[0].userId, 'alice-id');
  assert.equal(repository.rows[0].token, 'device-token-alice-0001');
  assert.equal(repository.rows[0].platform, 'android');
  assert.equal(info.platform, 'android');
  assert.equal('token' in info, false, 'наружу сырой токен не отдаём');

  await assert.rejects(
    () => tokens.register('alice-id', { token: 'short', platform: 'ios' }),
    /token/,
  );
});

test('2. повторная регистрация того же токена не создаёт дубль и обновляет lastSeen', async () => {
  const { repository, tokens } = setup();

  const first = await tokens.register('alice-id', {
    token: 'device-token-alice-0001',
    platform: 'android',
  });
  const second = await tokens.register('alice-id', {
    token: 'device-token-alice-0001',
    platform: 'ios',
  });

  assert.equal(repository.rows.length, 1);
  assert.equal(repository.rows[0].id, first.id);
  assert.equal(repository.rows[0].platform, 'ios');
  assert.equal(second.id, first.id);
  assert.ok(Date.parse(second.updatedAt) >= Date.parse(first.updatedAt));
});

test('3. токен перепривязывается к другому аккаунту при смене пользователя', async () => {
  const { repository, tokens } = setup();

  await tokens.register('alice-id', {
    token: 'shared-phone-token-0001',
    platform: 'android',
  });
  await tokens.register('bob-id', {
    token: 'shared-phone-token-0001',
    platform: 'android',
  });

  assert.equal(repository.rows.length, 1, 'строка одна, а не две');
  assert.equal(repository.rows[0].userId, 'bob-id');
  assert.deepEqual(await tokens.listForUser('alice-id'), []);
  assert.equal((await tokens.listForUser('bob-id')).length, 1);
});

test('4. у одного пользователя может быть несколько устройств', async () => {
  const { repository, tokens } = setup();

  await tokens.register('alice-id', { token: 'alice-phone-token-0001', platform: 'android' });
  await tokens.register('alice-id', { token: 'alice-tablet-token-0002', platform: 'ios' });
  await tokens.register('alice-id', { token: 'alice-browser-token-0003', platform: 'web' });

  assert.equal(repository.rows.length, 3);
  const listed = await tokens.listForUser('alice-id');
  assert.deepEqual(listed.map((row) => row.platform).sort(), ['android', 'ios', 'web']);
});

test('5. unregister удаляет только свой токен и не трогает чужой', async () => {
  const { repository, tokens } = setup();

  await tokens.register('alice-id', { token: 'alice-phone-token-0001', platform: 'android' });
  await tokens.register('bob-id', { token: 'bob-phone-token-0001', platform: 'ios' });

  // alice пытается снять токен bob — фильтр token + userId не даёт.
  await tokens.unregister('alice-id', 'bob-phone-token-0001');
  assert.equal(repository.rows.length, 2);
  assert.equal((await tokens.listForUser('bob-id')).length, 1);

  await tokens.unregister('alice-id', 'alice-phone-token-0001');
  assert.equal(repository.rows.length, 1);
  assert.deepEqual(await tokens.listForUser('alice-id'), []);
  assert.equal((await tokens.listForUser('bob-id')).length, 1);

  // Повторное снятие — не ошибка (идемпотентность).
  await tokens.unregister('alice-id', 'alice-phone-token-0001');
});

test('6. без ключей Firebase отправка не падает, а помечается skipped', async () => {
  const { tokens } = setup();
  const config = { get: () => undefined };
  const sender = new PushSenderService(config, tokens);

  assert.equal(sender.enabled, false);

  const result = await sender.sendToUser('alice-id', {
    title: 'Новое сообщение',
    body: 'Привет',
  });

  assert.deepEqual(result, {
    sent: 0,
    failed: 0,
    skipped: true,
    reason: 'not-configured',
  });
});
