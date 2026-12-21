/**
 * Юнит-тесты «фичей» сообщений: ответы, редактирование, реакции, пересылка,
 * вложения и поиск. БД и сеть не нужны: репозитории, RoomsService и шина
 * событий заменены in-memory заглушками. Проверяем снимки, права и события.
 *
 * Запуск: pnpm --filter @messenger/api test
 * (перед этим должен быть выполнен pnpm build — тесты идут по dist).
 */
import 'reflect-metadata';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ForbiddenException, NotFoundException, BadRequestException } from '@nestjs/common';
import { AttachmentKind, Limits, ReactionEmoji, STICKERS } from '@messenger/shared';
import { MessagesService } from '../dist/modules/messages/messages.service.js';

function matches(row, where) {
  return Object.entries(where).every(([key, value]) => row[key] === value);
}

/** Сравнение с учётом FindOperator из TypeORM (`In([...])` в loadReactions). */
function matchWhere(row, where) {
  return Object.entries(where).every(([key, value]) => {
    if (value && typeof value === 'object' && '_value' in value) {
      return Array.isArray(value._value)
        ? value._value.includes(row[key])
        : row[key] === value._value;
    }
    return row[key] === value;
  });
}

function createMessagesRepo(store, users, attachments, members) {
  let nextId = 0;
  const hydrate = (row) => {
    if (!row) return null;
    return {
      ...row,
      author: users.find((u) => u.id === row.authorId) ?? null,
      attachment: row.attachmentId
        ? attachments.find((a) => a.id === row.attachmentId) ?? null
        : null,
    };
  };
  const builder = () => {
    const params = {};
    let limit = Limits.historyDefaultLimit;
    const self = {
      leftJoinAndSelect() {
        return self;
      },
      where(_sql, values) {
        Object.assign(params, values ?? {});
        return self;
      },
      andWhere(_sql, values) {
        Object.assign(params, values ?? {});
        return self;
      },
      orderBy() {
        return self;
      },
      limit(n) {
        limit = n;
        return self;
      },
      async getMany() {
        let rows = store.filter((r) => !r.deletedAt);
        if (params.roomId) rows = rows.filter((r) => r.roomId === params.roomId);
        if (params.pattern) {
          const needle = String(params.pattern).replace(/^%|%$/g, '').toLowerCase();
          rows = rows.filter((r) => r.text.toLowerCase().includes(needle));
        }
        if (params.userId) {
          const allowed = new Set(
            members.filter((m) => m.userId === params.userId).map((m) => m.roomId),
          );
          rows = rows.filter((r) => allowed.has(r.roomId));
        }
        rows.sort((a, b) => b.createdAt - a.createdAt);
        return rows.slice(0, limit).map(hydrate);
      },
    };
    return self;
  };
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
    createQueryBuilder() {
      return builder();
    },
    async findOne({ where }) {
      return hydrate(store.find((r) => matches(r, where)) ?? null);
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

function createReactionsRepo(store) {
  let nextId = 0;
  return {
    store,
    async find({ where } = {}) {
      return store.filter((r) => (where ? matchWhere(r, where) : true));
    },
    createQueryBuilder() {
      return {
        insert() {
          return this;
        },
        values(v) {
          const dup = store.some(
            (r) =>
              r.messageId === v.messageId && r.userId === v.userId && r.emoji === v.emoji,
          );
          if (!dup) store.push({ id: `r-${++nextId}`, createdAt: new Date(), ...v });
          return this;
        },
        orIgnore() {
          return this;
        },
        async execute() {
          return { identifiers: [] };
        },
      };
    },
    async delete(where) {
      const before = store.length;
      for (let i = store.length - 1; i >= 0; i--) {
        if (matches(store[i], where)) store.splice(i, 1);
      }
      return { affected: before - store.length };
    },
  };
}

function createAttachmentsRepo(store) {
  let nextId = 0;
  return {
    store,
    async findOneBy(where) {
      return store.find((a) => matches(a, where)) ?? null;
    },
    // Пересылка копирует вложение: заводим новую запись с тем же URL и метаданными.
    create(values) {
      return { id: `att-copy-${++nextId}`, ...values };
    },
    async save(row) {
      if (!store.includes(row)) store.push(row);
      return row;
    },
  };
}

function createService({
  users = [],
  messages = [],
  members = [],
  reactions = [],
  attachments = [],
} = {}) {
  const messageStore = messages;
  const reactionStore = reactions;
  const attachmentStore = attachments;
  const events = {
    emitted: [],
    emit(name, payload) {
      this.emitted.push({ name, payload });
    },
  };
  const rooms = {
    async assertMember(roomId, userId) {
      const member = members.find((m) => m.roomId === roomId && m.userId === userId);
      if (!member) throw new ForbiddenException('не участник');
      return member;
    },
    async getRoomForMember(roomId, userId) {
      const member = members.find((m) => m.roomId === roomId && m.userId === userId);
      if (!member) throw new ForbiddenException('не участник');
      return { id: roomId };
    },
  };
  const hidden = {
    createQueryBuilder() {
      return {
        insert() { return this; },
        into() { return this; },
        values() { return this; },
        orIgnore() { return this; },
        async execute() { return {}; },
      };
    },
  };
  const service = new MessagesService(
    createMessagesRepo(messageStore, users, attachmentStore, members),
    createReactionsRepo(reactionStore),
    createAttachmentsRepo(attachmentStore),
    hidden,
    rooms,
    events,
  );
  return { service, messageStore, reactionStore, attachmentStore, events };
}

/** Сколько раз шина событий получила событие с таким именем. */
function eventsNamed(events, name) {
  return events.emitted.filter((e) => e.name === name);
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

  const msg = await service.create({ roomId: ROOM, authorId: ALICE.id, text: 'привет' });

  assert.equal(msg.replyTo, null);
  assert.equal(msg.editedAt, null);
  assert.equal(msg.reactions.length, 0);
  assert.equal(msg.attachment, null);
  assert.equal(msg.forwardedFrom, null);
  assert.equal(messageStore.length, 1);
  assert.equal(msg.authorUsername, 'alice');
});

test('create: снимок цитаты сохраняет автора и текст', async () => {
  const { service, messageStore } = createService({
    users: [ALICE, BOB],
    members: [member(ALICE.id), member(BOB.id)],
  });

  const parent = await service.create({ roomId: ROOM, authorId: BOB.id, text: 'исходное' });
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
    attachmentKind: null,
    attachmentMime: null,
    attachmentName: null,
    stickerId: null,
  });
  const stored = messageStore.find((m) => m.id === reply.id);
  assert.equal(stored.replyToAuthorUsername, 'bob');
  assert.equal(stored.replyToText, 'исходное');
});

test('create: длинный текст цитаты обрезается до replyPreviewMax', async () => {
  const { service } = createService({ users: [ALICE], members: [member(ALICE.id)] });
  const parent = await service.create({
    roomId: ROOM,
    authorId: ALICE.id,
    text: 'я'.repeat(Limits.replyPreviewMax + 50),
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
  const { service } = createService({ users: [ALICE], members: [member(ALICE.id)] });
  const foreign = await service.create({ roomId: 'room-2', authorId: ALICE.id, text: 'чужое' });

  await assert.rejects(
    service.create({ roomId: ROOM, authorId: ALICE.id, text: 'ответ', replyToId: foreign.id }),
    BadRequestException,
  );
});

test('create: шлёт событие message.created с готовым сообщением', async () => {
  const { service, events } = createService({ users: [ALICE], members: [member(ALICE.id)] });

  const msg = await service.create({ roomId: ROOM, authorId: ALICE.id, text: 'эй' });

  const created = eventsNamed(events, 'message.created');
  assert.equal(created.length, 1);
  assert.equal(created[0].payload.roomId, ROOM);
  assert.equal(created[0].payload.message.id, msg.id);
});

test('create: своё вложение прикрепляется, чужое — отклоняется', async () => {
  const attachment = {
    id: 'att-1',
    ownerId: ALICE.id,
    url: '/uploads/att-1.png',
    name: 'pic.png',
    size: 10,
    mime: 'image/png',
    width: null,
    height: null,
  };
  const { service } = createService({
    users: [ALICE, BOB],
    members: [member(ALICE.id), member(BOB.id)],
    attachments: [attachment],
  });

  const msg = await service.create({
    roomId: ROOM,
    authorId: ALICE.id,
    text: '',
    attachmentId: attachment.id,
  });
  assert.equal(msg.attachment.id, 'att-1');
  assert.equal(msg.attachment.url, '/uploads/att-1.png');

  await assert.rejects(
    service.create({ roomId: ROOM, authorId: BOB.id, text: '', attachmentId: 'att-1' }),
    BadRequestException,
  );
});

test('create: стикер можно отправить без текста', async () => {
  const { service } = createService({ users: [ALICE], members: [member(ALICE.id)] });
  const stickerId = STICKERS[0].id;

  const msg = await service.create({
    roomId: ROOM,
    authorId: ALICE.id,
    text: '',
    stickerId,
  });

  assert.equal(msg.text, '');
  assert.equal(msg.stickerId, stickerId);
  assert.equal(msg.attachment, null);
});

test('create: неизвестный стикер отклоняется', async () => {
  const { service, messageStore } = createService({
    users: [ALICE],
    members: [member(ALICE.id)],
  });

  await assert.rejects(
    service.create({
      roomId: ROOM,
      authorId: ALICE.id,
      text: '',
      stickerId: 'not-a-sticker',
    }),
    BadRequestException,
  );
  assert.equal(messageStore.length, 0);
});

test('create: метаданные вложения по умолчанию — file и null длительность', async () => {
  const attachment = {
    id: 'att-old',
    ownerId: ALICE.id,
    url: '/uploads/old.pdf',
    name: 'old.pdf',
    size: 10,
    mime: 'application/pdf',
    width: null,
    height: null,
  };
  const { service } = createService({
    users: [ALICE],
    members: [member(ALICE.id)],
    attachments: [attachment],
  });

  const msg = await service.create({
    roomId: ROOM,
    authorId: ALICE.id,
    text: '',
    attachmentId: attachment.id,
  });

  assert.equal(msg.attachment.kind, AttachmentKind.File);
  assert.equal(msg.attachment.durationMs, null);
});

test('edit: автор меняет текст, ставится editedAt и шлётся событие', async () => {
  const { service, messageStore, events } = createService({
    users: [ALICE],
    members: [member(ALICE.id)],
  });
  const msg = await service.create({ roomId: ROOM, authorId: ALICE.id, text: 'старое' });

  const updated = await service.edit(msg.id, ROOM, ALICE.id, 'новое');

  assert.equal(updated.text, 'новое');
  assert.ok(updated.editedAt);
  assert.equal(messageStore.find((m) => m.id === msg.id).text, 'новое');
  const updates = eventsNamed(events, 'message.updated');
  assert.equal(updates.length, 1);
  assert.equal(updates[0].payload.message.text, 'новое');
});

test('edit: чужое сообщение редактировать нельзя', async () => {
  const { service } = createService({
    users: [ALICE, BOB],
    members: [member(ALICE.id), member(BOB.id)],
  });
  const msg = await service.create({ roomId: ROOM, authorId: BOB.id, text: 'не твоё' });

  await assert.rejects(service.edit(msg.id, ROOM, ALICE.id, 'взлом'), ForbiddenException);
});

test('edit: сообщение из другого чата не находится', async () => {
  const { service } = createService({ users: [ALICE], members: [member(ALICE.id)] });
  const foreign = await service.create({ roomId: 'room-2', authorId: ALICE.id, text: 'чужое' });

  await assert.rejects(service.edit(foreign.id, ROOM, ALICE.id, 'нет'), NotFoundException);
});

test('remove: автор удаляет своё сообщение', async () => {
  const { service, messageStore } = createService({
    users: [ALICE],
    members: [member(ALICE.id)],
  });
  const msg = await service.create({ roomId: ROOM, authorId: ALICE.id, text: 'удали меня' });

  await service.remove(msg.id, ROOM, ALICE.id);

  assert.ok(messageStore.find((m) => m.id === msg.id).deletedAt);
});

test('remove: участник без роли владельца не удаляет чужое', async () => {
  const { service } = createService({
    users: [ALICE, BOB],
    members: [member(ALICE.id), member(BOB.id)],
  });
  const msg = await service.create({ roomId: ROOM, authorId: BOB.id, text: 'не удаляй' });

  await assert.rejects(service.remove(msg.id, ROOM, ALICE.id), ForbiddenException);
});

test('remove: владелец чата удаляет чужое сообщение', async () => {
  const { service, messageStore } = createService({
    users: [ALICE, BOB],
    members: [member(ALICE.id, 'owner'), member(BOB.id)],
  });
  const msg = await service.create({ roomId: ROOM, authorId: BOB.id, text: 'чужое' });

  await service.remove(msg.id, ROOM, ALICE.id);

  assert.ok(messageStore.find((m) => m.id === msg.id).deletedAt);
});

test('reactions: добавить и снять свою реакцию', async () => {
  const { service, reactionStore, events } = createService({
    users: [ALICE, BOB],
    members: [member(ALICE.id), member(BOB.id)],
  });
  const msg = await service.create({ roomId: ROOM, authorId: BOB.id, text: 'привет' });

  const afterAdd = await service.addReaction(msg.id, ROOM, ALICE.id, '👍');
  assert.deepEqual(afterAdd.reactions, [{ emoji: '👍', userIds: [ALICE.id] }]);
  assert.equal(reactionStore.length, 1);

  // Та же реакция повторно — не задваивается.
  const again = await service.addReaction(msg.id, ROOM, ALICE.id, '👍');
  assert.deepEqual(again.reactions, [{ emoji: '👍', userIds: [ALICE.id] }]);
  assert.equal(reactionStore.length, 1);

  // Второй пользователь — в том же эмодзи уже двое.
  const two = await service.addReaction(msg.id, ROOM, BOB.id, '👍');
  assert.deepEqual(two.reactions, [{ emoji: '👍', userIds: [ALICE.id, BOB.id] }]);

  const afterRemove = await service.removeReaction(msg.id, ROOM, ALICE.id, '👍');
  assert.deepEqual(afterRemove.reactions, [{ emoji: '👍', userIds: [BOB.id] }]);
  assert.equal(eventsNamed(events, 'message.updated').length, 4);
});

test('reactions: недопустимый эмодзи отклоняется', async () => {
  const { service } = createService({ users: [ALICE], members: [member(ALICE.id)] });
  const msg = await service.create({ roomId: ROOM, authorId: ALICE.id, text: 'x' });

  await assert.rejects(
    service.addReaction(msg.id, ROOM, ALICE.id, '💩'),
    BadRequestException,
  );
  // Набор эмодзи — из общего контракта.
  assert.ok(ReactionEmoji.includes('👍'));
});

test('removeReaction: недопустимый эмодзи отклоняется', async () => {
  const { service } = createService({ users: [ALICE], members: [member(ALICE.id)] });
  const msg = await service.create({ roomId: ROOM, authorId: ALICE.id, text: 'x' });

  await assert.rejects(
    service.removeReaction(msg.id, ROOM, ALICE.id, '💩'),
    BadRequestException,
  );
});

test('forward: копирует текст и вложение, сохраняет снимок источника', async () => {
  const { service, messageStore, events } = createService({
    users: [ALICE, BOB],
    members: [
      member(ALICE.id),
      member(BOB.id),
      { roomId: 'room-2', userId: ALICE.id, role: 'member' },
    ],
  });
  const source = await service.create({ roomId: ROOM, authorId: BOB.id, text: 'важное' });

  const forwarded = await service.forward(source.id, ROOM, 'room-2', ALICE.id);

  assert.equal(forwarded.text, 'важное');
  assert.equal(forwarded.roomId, 'room-2');
  assert.equal(forwarded.authorId, ALICE.id);
  assert.deepEqual(forwarded.forwardedFrom, { id: source.id, authorUsername: 'bob' });
  assert.equal(messageStore.filter((m) => m.roomId === 'room-2').length, 1);
  assert.equal(eventsNamed(events, 'message.created').length, 2);
});

test('forward: нельзя переслать в чат, где ты не участник', async () => {
  const { service } = createService({ users: [ALICE], members: [member(ALICE.id)] });
  const source = await service.create({ roomId: ROOM, authorId: ALICE.id, text: 'важное' });

  await assert.rejects(
    service.forward(source.id, ROOM, 'room-2', ALICE.id),
    ForbiddenException,
  );
});

test('forward: копирует голосовое вложение и стикер вместе с метаданными', async () => {
  const attachment = {
    id: 'att-voice',
    ownerId: BOB.id,
    url: '/uploads/voice.m4a',
    name: 'voice.m4a',
    size: 128,
    mime: 'audio/mp4',
    width: null,
    height: null,
    kind: AttachmentKind.Voice,
    durationMs: 12_000,
  };
  const { service, attachmentStore } = createService({
    users: [ALICE, BOB],
    members: [
      member(ALICE.id),
      member(BOB.id),
      { roomId: 'room-2', userId: ALICE.id, role: 'member' },
    ],
    attachments: [attachment],
  });
  const source = await service.create({
    roomId: ROOM,
    authorId: BOB.id,
    text: '',
    attachmentId: attachment.id,
    stickerId: STICKERS[0].id,
  });

  const forwarded = await service.forward(source.id, ROOM, 'room-2', ALICE.id);

  assert.equal(forwarded.stickerId, STICKERS[0].id);
  assert.ok(forwarded.attachment);
  assert.notEqual(forwarded.attachment.id, attachment.id);
  assert.equal(forwarded.attachment.url, attachment.url);
  assert.equal(forwarded.attachment.kind, AttachmentKind.Voice);
  assert.equal(forwarded.attachment.durationMs, 12_000);
  assert.equal(attachmentStore.length, 2);
  assert.equal(attachmentStore[1].ownerId, ALICE.id);
});

test('findByRoom: только участник видит историю, свежие сверху заготовки', async () => {
  const { service } = createService({
    users: [ALICE],
    members: [member(ALICE.id)],
  });
  await service.create({ roomId: ROOM, authorId: ALICE.id, text: 'первое' });
  await service.create({ roomId: ROOM, authorId: ALICE.id, text: 'второе' });

  const page = await service.findByRoom(ROOM, ALICE.id, { limit: 50 });
  assert.equal(page.messages.length, 2);
  assert.equal(page.hasMore, false);

  // Пользователь не в комнате — истории нет.
  const outsider = createService({
    users: [BOB],
    members: [member(ALICE.id)],
  });
  await assert.rejects(
    outsider.service.findByRoom(ROOM, BOB.id, { limit: 50 }),
    ForbiddenException,
  );
});

test('findByRoom: limit+1 определяет hasMore', async () => {
  const { service } = createService({ users: [ALICE], members: [member(ALICE.id)] });
  for (let i = 0; i < 3; i++) {
    await service.create({ roomId: ROOM, authorId: ALICE.id, text: `м${i}` });
  }

  const page = await service.findByRoom(ROOM, ALICE.id, { limit: 2 });
  assert.equal(page.messages.length, 2);
  assert.equal(page.hasMore, true);
});

test('search: находит только сообщения в моих чатах', async () => {
  const { service } = createService({
    users: [ALICE, BOB],
    members: [
      member(ALICE.id),
      member(BOB.id),
      { roomId: 'room-2', userId: BOB.id, role: 'member' },
    ],
  });
  await service.create({ roomId: ROOM, authorId: ALICE.id, text: 'найди меня' });
  await service.create({ roomId: 'room-2', authorId: BOB.id, text: 'найди меня тоже' });

  const found = await service.search(ALICE.id, 'найди', Limits.searchMessagesLimit);

  assert.equal(found.length, 1);
  assert.equal(found[0].roomId, ROOM);
  assert.equal(found[0].text, 'найди меня');
});
