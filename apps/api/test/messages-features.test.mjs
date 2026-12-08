/**
 * Юнит-тесты ответов и редактирования сообщений. БД и сеть не нужны:
 * репозиторий сообщений, RoomsService и шина событий заменены in-memory
 * заглушками. Проверяем снимок цитаты, права и событие message:updated.
 *
 * Запуск: pnpm --filter @messenger/api test
 * (перед этим должен быть выполнен pnpm build — тесты идут по dist).
 */
import 'reflect-metadata';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ForbiddenException, NotFoundException, BadRequestException } from '@nestjs/common';
import { Limits } from '@messenger/shared';
import { MessagesService } from '../dist/modules/messages/messages.service.js';

function matches(row, where) {
  return Object.entries(where).every(([key, value]) => row[key] === value);
}

function createMessagesRepo(store, users) {
  let nextId = 0;
  const withAuthor = (row) =>
    row ? { ...row, author: users.find((u) => u.id === row.authorId) ?? null } : null;
  return {
    store,
    create(values) {
      return {
        id: `msg-${++nextId}`,
        createdAt: new Date(),
        editedAt: null,
        deletedAt: null,
        ...values,
      };
    },
    async save(row) {
      if (!store.includes(row)) store.push(row);
      return row;
    },
    async findOne({ where }) {
      return withAuthor(store.find((r) => matches(r, where)) ?? null);
    },
    async findOneBy(where) {
      return store.find((r) => matches(r, where)) ?? null;
    },
    async update(criteria, patch) {
      const affected = store.filter((r) => matches(r, criteria));
      for (const row of affected) Object.assign(row, patch);
      return { affected: affected.length };
    },
    async softDelete(criteria) {
      const affected = store.filter((r) => matches(r, criteria));
      for (const row of affected) row.deletedAt = new Date();
      return { affected: affected.length };
    },
  };
}

function createService({ users = [], messages = [], members = [] } = {}) {
  const messageStore = messages;
  const events = {
    emitted: [],
    emit(name, payload) {
      this.emitted.push({ name, payload });
    },
  };
  const rooms = {
    async assertMember(roomId, userId) {
      const member = members.find(
        (m) => m.roomId === roomId && m.userId === userId,
      );
      if (!member) throw new ForbiddenException('не участник');
      return member;
    },
  };
  const service = new MessagesService(
    createMessagesRepo(messageStore, users),
    rooms,
    events,
  );
  return { service, messageStore, events };
}

const ALICE = { id: 'u-alice', username: 'alice' };
const BOB = { id: 'u-bob', username: 'bob' };
const ROOM = 'room-1';

function member(userId, role = 'member') {
  return { roomId: ROOM, userId, role };
}

test('create: без replyToId цитата пустая', async () => {
  const { service, messageStore } = createService({
    users: [ALICE],
    members: [member(ALICE.id)],
  });

  const msg = await service.create({
    roomId: ROOM,
    authorId: ALICE.id,
    text: 'привет',
  });

  assert.equal(msg.replyTo, null);
  assert.equal(msg.editedAt, null);
  assert.equal(messageStore.length, 1);
  assert.equal(msg.authorUsername, 'alice');
});

test('create: снимок цитаты сохраняет автора и текст', async () => {
  const { service, messageStore } = createService({
    users: [ALICE, BOB],
    members: [member(ALICE.id), member(BOB.id)],
  });

  const parent = await service.create({
    roomId: ROOM,
    authorId: BOB.id,
    text: 'исходное',
  });

  const reply = await service.create({
    roomId: ROOM,
    authorId: ALICE.id,
    text: 'ответ',
    replyToId: parent.id,
  });

  assert.deepEqual(reply.replyTo, {
    id: parent.id,
    authorUsername: 'bob',
    text: 'исходное',
  });
  const stored = messageStore.find((m) => m.id === reply.id);
  assert.equal(stored.replyToId, parent.id);
  assert.equal(stored.replyToAuthorUsername, 'bob');
  assert.equal(stored.replyToText, 'исходное');
});

test('create: длинный текст цитаты обрезается до replyPreviewMax', async () => {
  const { service } = createService({
    users: [ALICE],
    members: [member(ALICE.id)],
  });
  const long = 'я'.repeat(Limits.replyPreviewMax + 50);
  const parent = await service.create({
    roomId: ROOM,
    authorId: ALICE.id,
    text: long,
  });

  const reply = await service.create({
    roomId: ROOM,
    authorId: ALICE.id,
    text: 'ок',
    replyToId: parent.id,
  });

  assert.equal(reply.replyTo.text.length, Limits.replyPreviewMax);
  assert.ok(reply.replyTo.text.endsWith('…'));
});

test('create: ответ на сообщение из другого чата отклоняется', async () => {
  const { service } = createService({
    users: [ALICE],
    members: [member(ALICE.id)],
  });
  const foreign = await service.create({
    roomId: 'room-2',
    authorId: ALICE.id,
    text: 'чужое',
  });

  await assert.rejects(
    service.create({
      roomId: ROOM,
      authorId: ALICE.id,
      text: 'ответ',
      replyToId: foreign.id,
    }),
    BadRequestException,
  );
});

test('edit: автор меняет текст, ставится editedAt и шлётся событие', async () => {
  const { service, messageStore, events } = createService({
    users: [ALICE],
    members: [member(ALICE.id)],
  });
  const msg = await service.create({
    roomId: ROOM,
    authorId: ALICE.id,
    text: 'старое',
  });

  const updated = await service.edit(msg.id, ROOM, ALICE.id, 'новое');

  assert.equal(updated.text, 'новое');
  assert.ok(updated.editedAt);
  assert.equal(messageStore.find((m) => m.id === msg.id).text, 'новое');
  assert.equal(events.emitted.length, 1);
  assert.equal(events.emitted[0].name, 'message.updated');
  assert.equal(events.emitted[0].payload.message.text, 'новое');
});

test('edit: чужое сообщение редактировать нельзя', async () => {
  const { service } = createService({
    users: [ALICE, BOB],
    members: [member(ALICE.id), member(BOB.id)],
  });
  const msg = await service.create({
    roomId: ROOM,
    authorId: BOB.id,
    text: 'не твоё',
  });

  await assert.rejects(
    service.edit(msg.id, ROOM, ALICE.id, 'взлом'),
    ForbiddenException,
  );
});

test('edit: сообщение из другого чата не находится', async () => {
  const { service } = createService({
    users: [ALICE],
    members: [member(ALICE.id)],
  });
  const foreign = await service.create({
    roomId: 'room-2',
    authorId: ALICE.id,
    text: 'чужое',
  });

  await assert.rejects(
    service.edit(foreign.id, ROOM, ALICE.id, 'нет'),
    NotFoundException,
  );
});

test('remove: автор удаляет своё сообщение', async () => {
  const { service, messageStore } = createService({
    users: [ALICE],
    members: [member(ALICE.id)],
  });
  const msg = await service.create({
    roomId: ROOM,
    authorId: ALICE.id,
    text: 'удали меня',
  });

  await service.remove(msg.id, ROOM, ALICE.id);

  assert.ok(messageStore.find((m) => m.id === msg.id).deletedAt);
});

test('remove: участник без роли владельца не удаляет чужое', async () => {
  const { service } = createService({
    users: [ALICE, BOB],
    members: [member(ALICE.id), member(BOB.id)],
  });
  const msg = await service.create({
    roomId: ROOM,
    authorId: BOB.id,
    text: 'не удаляй',
  });

  await assert.rejects(
    service.remove(msg.id, ROOM, ALICE.id),
    ForbiddenException,
  );
});
