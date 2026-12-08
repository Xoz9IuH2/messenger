/**
 * Проверка врезки пушей в чат-гейтвей.
 *
 * Без Firebase: подменяем PushSenderService заглушкой и проверяем, что
 * sendToUser вызывается ровно для офлайн-участников — не для автора
 * и не для того, кто сейчас сидит в чате.
 *
 * Запуск после pnpm build.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { ChatGateway } from "../dist/modules/chat/chat.gateway.js";

const AUTHOR = { id: "author", username: "alice" };
const ONLINE = { userId: "online", username: "bob" };
const OFFLINE = { userId: "offline", username: "carol" };

function makeGateway({ members, onlineIds = [], pushImpl } = {}) {
  const calls = [];
  const push = {
    sendToUser:
      pushImpl ??
      (async (userId, notification) => {
        calls.push({ userId, notification });
        return { sent: 1, failed: 0, skipped: false };
      }),
  };
  const gateway = new ChatGateway(
    {}, // jwt
    { listMembers: async () => members ?? [] }, // roomsService
    {}, // messagesService
    { snapshot: () => onlineIds.map((userId) => ({ userId })) }, // presence
    {}, // usersService
    push,
  );
  return { gateway, calls };
}

test("пуш уходит только офлайн-участнику, не автору и не онлайн", async () => {
  const { gateway, calls } = makeGateway({
    members: [
      { userId: AUTHOR.id, username: AUTHOR.username },
      ONLINE,
      OFFLINE,
    ],
    onlineIds: [ONLINE.userId],
  });

  await gateway.notifyOfflineMembers("room-1", AUTHOR, "привет");

  assert.equal(calls.length, 1);
  assert.equal(calls[0].userId, OFFLINE.userId);
  assert.deepEqual(calls[0].notification, {
    title: AUTHOR.username,
    body: "привет",
    data: { roomId: "room-1" },
  });
});

test("ошибка отправки не выкидывает исключение наружу", async () => {
  const { gateway } = makeGateway({
    members: [OFFLINE],
    pushImpl: async () => {
      throw new Error("FCM недоступен");
    },
  });

  await gateway.notifyOfflineMembers("room-1", AUTHOR, "текст");
  // если исключение вышло — тест упал бы сам
  assert.ok(true);
});

test("ошибка получения участников не ломает отправку сообщения", async () => {
  const gateway = new ChatGateway(
    {},
    {
      listMembers: async () => {
        throw new Error("БД недоступна");
      },
    },
    {},
    { snapshot: () => [] },
    {},
    { sendToUser: async () => ({ sent: 0, failed: 0, skipped: true }) },
  );

  await gateway.notifyOfflineMembers("room-1", AUTHOR, "текст");
  assert.ok(true);
});
