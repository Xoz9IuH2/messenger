/**
 * Юнит-тесты групповых чатов. БД и сеть не нужны: репозитории, UsersService
 * и шина событий заменены in-memory заглушками. Проверяем правила доступа
 * и состав участников, а не SQL.
 *
 * Запуск: pnpm --filter @messenger/api test
 * (перед этим должен быть выполнен pnpm build — тесты идут по dist).
 */
import 'reflect-metadata';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { RoomsService } from '../dist/modules/rooms/rooms.service.js';

/** Оператор сравнения TypeORM (In) приходит FindOperator. */
function matches(row, where) {
  return Object.entries(where).every(([key, value]) => {
    if (value && typeof value === 'object' && '_type' in value) {
      if (value._type === 'in') {
        return value._value.includes(row[key]);
      }
      if (value._type === 'isNull') {
        return row[key] === null || row[key] === undefined;
      }
    }
    return row[key] === value;
  });
}

/** Минимум Repository API, который использует RoomsService. */
function createRepo(store, idPrefix) {
  let nextId = 0;
  return {
    store,
    create(values) {
      return {
        id: `${idPrefix}-${++nextId}`,
        createdAt: new Date(),
        joinedAt: new Date(),
        ...values,
      };
    },
    async save(rowOrRows) {
      const rows = Array.isArray(rowOrRows) ? rowOrRows : [rowOrRows];
      for (const row of rows) {
        if (!store.includes(row)) {
          store.push(row);
        }
      }
      return rowOrRows;
    },
    async findOneBy(where) {
      return store.find((row) => matches(row, where)) ?? null;
    },
    async findOne({ where }) {
      return store.find((row) => matches(row, where)) ?? null;
    },
    async findBy(where) {
      return store.filter((row) => matches(row, where));
    },
    async find({ where }) {
      return store.filter((row) => matches(row, where));
    },
    async update(criteria, patch) {
      const affected = store.filter((row) => matches(row, criteria));
      for (const row of affected) {
        Object.assign(row, patch);
      }
      return { affected: affected.length };
    },
    async countBy(where) {
      return store.filter((row) => matches(row, where)).length;
    },
    async delete(criteria) {
      const doomed = store.filter((row) => matches(row, criteria));
      for (const row of doomed) {
        store.splice(store.indexOf(row), 1);
      }
      return { affected: doomed.length };
    },
    async softDelete(criteria) {
      const affected = store.filter((row) => matches(row, criteria));
      for (const row of affected) {
        row.deletedAt = new Date();
      }
      return { affected: affected.length };
    },
  };
}

/** Пустой конструктор запросов: lastMessages/unread в тестах не важны. */
function createFakeMessages() {
  const qb = {
    leftJoin: () => qb,
    innerJoin: () => qb,
    select: () => qb,
    addSelect: () => qb,
    where: () => qb,
    andWhere: () => qb,
    orderBy: () => qb,
    addOrderBy: () => qb,
    groupBy: () => qb,
    async getRawMany() {
      return [];
    },
  };
  return {
    createQueryBuilder() {
      return qb;
    },
  };
}

function createFakeUsers(users) {
  return {
    users,
    async findByUsername(username) {
      return (
        users.find(
          (user) => user.username.toLowerCase() === username.toLowerCase(),
        ) ?? null
      );
    },
    async findByUsernames(usernamesLower) {
      const wanted = new Set(usernamesLower);
      return users.filter((user) => wanted.has(user.username.toLowerCase()));
    },
  };
}

function createService({ users = [], rooms = [], members = [] } = {}) {
  const roomStore = rooms;
  const memberStore = members;
  const roomsRepo = createRepo(roomStore, 'room');
  const membersRepo = createRepo(memberStore, 'member');
  const events = {
    emitted: [],
    emit(name, payload) {
      this.emitted.push({ name, payload });
    },
  };
  const service = new RoomsService(
    roomsRepo,
    membersRepo,
    createFakeMessages(),
    createFakeUsers(users),
    events,
  );
  return { service, roomStore, memberStore, events };
}

const ALICE = { id: 'u-alice', username: 'alice' };
const BOB = { id: 'u-bob', username: 'bob' };
const DAVE = { id: 'u-dave', username: 'dave' };

/** Кладём готовую группу с владельцем и участником прямо в заглушки. */
function seedGroup(store) {
  store.roomStore.push({
    id: 'room-g',
    type: 'group',
    name: 'Old',
    createdById: ALICE.id,
    createdAt: new Date(),
  });
  store.memberStore.push({
    id: 'm-alice',
    roomId: 'room-g',
    userId: ALICE.id,
    role: 'owner',
    joinedAt: new Date(),
  });
  store.memberStore.push({
    id: 'm-bob',
    roomId: 'room-g',
    userId: BOB.id,
    role: 'member',
    joinedAt: new Date(),
  });
}

test('createGroupRoom: владелец + приглашённые, тип group, название сохранено', async () => {
  const store = createService({ users: [ALICE, BOB, DAVE] });

  const room = await store.service.createGroupRoom(ALICE.id, 'Друзья', [
    'bob',
    'dave',
    'nosuchuser',
  ]);

  assert.equal(room.type, 'group');
  assert.equal(room.name, 'Друзья');
  assert.equal(room.peer, null);
  assert.equal(room.createdById, ALICE.id);
  assert.equal(store.roomStore.length, 1);

  assert.equal(store.memberStore.length, 3);
  assert.equal(store.memberStore.find((m) => m.userId === ALICE.id).role, 'owner');
  assert.equal(store.memberStore.find((m) => m.userId === BOB.id).role, 'member');
  assert.equal(store.memberStore.find((m) => m.userId === DAVE.id).role, 'member');
  assert.ok(!store.memberStore.some((m) => m.userId === 'u-nosuchuser'));
});

test('createGroupRoom: несуществующий username молча пропущен', async () => {
  const store = createService({ users: [ALICE, BOB] });

  await store.service.createGroupRoom(ALICE.id, 'G', ['bob', 'ghost']);

  assert.equal(store.memberStore.length, 2, 'владелец + только найденный bob');
  assert.ok(!store.memberStore.some((m) => m.userId === 'u-ghost'));
});

test('createGroupRoom: себя в списке игнорируем, дубликаты схлопываем', async () => {
  const store = createService({ users: [ALICE, BOB] });

  await store.service.createGroupRoom(ALICE.id, 'G', [
    'bob',
    'Bob',
    ' bob ',
    'alice',
    '',
  ]);

  assert.equal(store.memberStore.length, 2, 'alice(owner) + bob, без дублей');
  assert.equal(
    store.memberStore.filter((m) => m.userId === BOB.id).length,
    1,
  );
});

test('createGroupRoom: оповещает приглашённых (room.updated), но не себя', async () => {
  const store = createService({ users: [ALICE, BOB, DAVE] });

  await store.service.createGroupRoom(ALICE.id, 'G', ['bob', 'dave']);

  assert.equal(store.events.emitted.length, 1);
  assert.equal(store.events.emitted[0].name, 'room.updated');
  assert.deepEqual(
    [...store.events.emitted[0].payload.userIds].sort(),
    [BOB.id, DAVE.id].sort(),
  );
});

test('createGroupRoom: больше лимита участников -> 400', async () => {
  const many = Array.from({ length: 100 }, (_, i) => ({
    id: `u-${i}`,
    username: `user${i}`,
  }));
  const store = createService({ users: [ALICE, ...many] });

  await assert.rejects(
    store.service.createGroupRoom(
      ALICE.id,
      'G',
      many.map((user) => user.username),
    ),
    (error) => error?.getStatus?.() === 400,
  );
  assert.equal(store.roomStore.length, 0, 'при отказе группа не создаётся');
});

test('renameRoom: владелец переименовывает и оповещает всех участников', async () => {
  const store = createService({ users: [ALICE, BOB] });
  seedGroup(store);

  const room = await store.service.renameRoom('room-g', ALICE.id, 'New name');

  assert.equal(room.name, 'New name');
  assert.equal(store.roomStore[0].name, 'New name');
  assert.deepEqual(
    [...store.events.emitted.at(-1).payload.userIds].sort(),
    [ALICE.id, BOB.id].sort(),
  );
});

test('renameRoom: не владелец -> 403', async () => {
  const store = createService({ users: [ALICE, BOB] });
  seedGroup(store);

  await assert.rejects(
    store.service.renameRoom('room-g', BOB.id, 'Hack'),
    (error) => error?.getStatus?.() === 403,
  );
});

test('renameRoom: не группа -> 403, несуществующий чат -> 404', async () => {
  const store = createService({ users: [ALICE] });
  store.roomStore.push({
    id: 'room-general',
    type: 'general',
    name: 'general',
    createdById: null,
    createdAt: new Date(),
  });
  store.memberStore.push({
    id: 'gm',
    roomId: 'room-general',
    userId: ALICE.id,
    role: 'member',
    joinedAt: new Date(),
  });

  await assert.rejects(
    store.service.renameRoom('room-general', ALICE.id, 'X'),
    (error) => error?.getStatus?.() === 403,
  );
  await assert.rejects(
    store.service.renameRoom('room-none', ALICE.id, 'X'),
    (error) => error?.getStatus?.() === 404,
  );
});

test('addMember: владелец добавляет в группу и оповещает добавленного', async () => {
  const store = createService({ users: [ALICE, BOB, DAVE] });
  seedGroup(store);

  const member = await store.service.addMember('room-g', ALICE.id, 'dave');

  assert.equal(member.userId, DAVE.id);
  assert.equal(member.role, 'member');
  assert.ok(store.memberStore.some((m) => m.userId === DAVE.id));
  assert.deepEqual(store.events.emitted.at(-1).payload.userIds, [DAVE.id]);
});

test('addMember: повторное добавление идемпотентно', async () => {
  const store = createService({ users: [ALICE, BOB] });
  seedGroup(store);
  const before = store.memberStore.length;

  const again = await store.service.addMember('room-g', ALICE.id, 'bob');

  assert.equal(again.userId, BOB.id);
  assert.equal(store.memberStore.length, before, 'дубль не создаётся');
});

test('addMember: не владелец / в general / в личку -> 403', async () => {
  const store = createService({ users: [ALICE, BOB, DAVE] });
  seedGroup(store);
  store.roomStore.push(
    { id: 'room-general', type: 'general', name: 'general', createdById: null, createdAt: new Date() },
    { id: 'room-private', type: 'private', name: null, createdById: ALICE.id, createdAt: new Date() },
  );
  store.memberStore.push(
    { id: 'gm', roomId: 'room-general', userId: ALICE.id, role: 'member', joinedAt: new Date() },
    { id: 'pm', roomId: 'room-private', userId: ALICE.id, role: 'owner', joinedAt: new Date() },
    { id: 'pm2', roomId: 'room-private', userId: BOB.id, role: 'member', joinedAt: new Date() },
  );

  await assert.rejects(
    store.service.addMember('room-g', BOB.id, 'dave'),
    (error) => error?.getStatus?.() === 403,
  );
  await assert.rejects(
    store.service.addMember('room-general', ALICE.id, 'dave'),
    (error) => error?.getStatus?.() === 403,
  );
  await assert.rejects(
    store.service.addMember('room-private', ALICE.id, 'dave'),
    (error) => error?.getStatus?.() === 403,
  );
});

test('addMember: несуществующий пользователь -> 404', async () => {
  const store = createService({ users: [ALICE, BOB] });
  seedGroup(store);

  await assert.rejects(
    store.service.addMember('room-g', ALICE.id, 'ghost'),
    (error) => error?.getStatus?.() === 404,
  );
});

test('addMember: группа заполнена до лимита -> 400', async () => {
  const store = createService({ users: [ALICE, BOB, DAVE] });
  seedGroup(store);
  // 100 = лимит: владелец уже есть, добираем до 100.
  for (let i = 2; i < 100; i += 1) {
    store.memberStore.push({
      id: `filler-${i}`,
      roomId: 'room-g',
      userId: `u-filler-${i}`,
      role: 'member',
      joinedAt: new Date(),
    });
  }
  assert.equal(store.memberStore.filter((m) => m.roomId === 'room-g').length, 100);

  await assert.rejects(
    store.service.addMember('room-g', ALICE.id, 'dave'),
    (error) => error?.getStatus?.() === 400,
  );
});

test('removeMember: владелец убирает участника и оповещает его', async () => {
  const store = createService({ users: [ALICE, BOB] });
  seedGroup(store);

  await store.service.removeMember('room-g', ALICE.id, BOB.id);

  assert.ok(!store.memberStore.some((m) => m.userId === BOB.id));
  assert.deepEqual(store.events.emitted.at(-1).payload.userIds, [BOB.id]);
});

test('removeMember: участник выходит сам без оповещения', async () => {
  const store = createService({ users: [ALICE, BOB] });
  seedGroup(store);

  await store.service.removeMember('room-g', BOB.id, BOB.id);

  assert.ok(!store.memberStore.some((m) => m.userId === BOB.id));
  assert.equal(store.events.emitted.length, 0, 'выходящий и так знает');
});

test('removeMember: не владелец убирать других -> 403', async () => {
  const store = createService({ users: [ALICE, BOB, DAVE] });
  seedGroup(store);
  store.memberStore.push({
    id: 'm-dave',
    roomId: 'room-g',
    userId: DAVE.id,
    role: 'member',
    joinedAt: new Date(),
  });

  await assert.rejects(
    store.service.removeMember('room-g', BOB.id, DAVE.id),
    (error) => error?.getStatus?.() === 403,
  );
});

test('removeMember: владельца убрать нельзя -> 403, чужого -> 404', async () => {
  const store = createService({ users: [ALICE, BOB, DAVE] });
  seedGroup(store);

  await assert.rejects(
    store.service.removeMember('room-g', ALICE.id, ALICE.id),
    (error) => error?.getStatus?.() === 403,
  );
  await assert.rejects(
    store.service.removeMember('room-g', ALICE.id, DAVE.id),
    (error) => error?.getStatus?.() === 404,
  );
});

test('addMember: не состоящий в чате получает 403', async () => {
  const store = createService({ users: [ALICE, BOB, DAVE] });
  seedGroup(store);

  await assert.rejects(
    store.service.addMember('room-g', DAVE.id, 'bob'),
    (error) => error?.getStatus?.() === 403,
  );
});

test('deleteRoom: группу удаляет только владелец', async () => {
  const store = createService({ users: [ALICE, BOB] });
  seedGroup(store);

  await assert.rejects(
    store.service.deleteRoom('room-g', BOB.id),
    (error) => error?.getStatus?.() === 403,
  );
  await store.service.deleteRoom('room-g', ALICE.id);
  assert.ok(store.roomStore[0].deletedAt, 'группа помечена удалённой');
});
