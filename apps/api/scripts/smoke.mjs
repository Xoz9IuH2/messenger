/**
 * Проверочный скрипт стыковки: один файл, который проходит весь путь
 * регистрация -> чаты -> сокет -> история -> права. Если он зелёный,
 * ветку можно отдавать вебу.
 *
 * Запуск (сервер должен быть поднят на API_URL):
 *   node apps/api/scripts/smoke.mjs
 *   API_URL=http://localhost:3000 node apps/api/scripts/smoke.mjs
 *
 * Код возврата: 0 — все проверки прошли, 1 — есть провалы.
 */
import { createHash } from 'node:crypto';
import { contactHashInput } from '@messenger/shared';
import { io } from 'socket.io-client';

const API = process.env.API_URL ?? 'http://localhost:3000';
const PASSWORD = 'secret123';
/** Метка прогона: в общей комнате накапливаются сообщения, ищем именно своё. */
const RUN = Date.now().toString().slice(-6);

let passed = 0;
const failures = [];

function check(name, ok, extra = '') {
  if (ok) {
    passed += 1;
    console.log(`OK   ${name}${extra ? ` :: ${extra}` : ''}`);
  } else {
    failures.push(name);
    console.log(`FAIL ${name}${extra ? ` :: ${extra}` : ''}`);
  }
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Чаты одной группы идут от новых к старым: каждая дата не раньше следующей.
 * dateOf отдаёт null для чатов из другой группы — их пропускаем.
 */
function chatsInOrder(rooms, dateOf) {
  const dates = rooms
    .map(dateOf)
    .filter(Boolean)
    .map((date) => Date.parse(date));
  return dates.every((date, i) => i === 0 || dates[i - 1] >= date);
}

async function api(method, path, body, token) {
  const response = await fetch(`${API}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await response.text();
  let parsed = text;
  try {
    parsed = JSON.parse(text);
  } catch {
    // оставляем как текст
  }
  return { status: response.status, body: parsed };
}

/** Регистрирует, если ещё нет, и логинится. Возвращает токен и профиль. */
async function registerAndLogin(username) {
  const email = `${username}@example.com`;
  const registration = await api('POST', '/auth/register', {
    username,
    password: PASSWORD,
    email,
  });
  const login = await api('POST', '/auth/login', { username, password: PASSWORD });
  if (login.status !== 201) {
    console.error(
      `Не удалось залогиниться за ${username}: ${login.status} ${JSON.stringify(login.body)}`,
    );
    process.exit(1);
  }
  return {
    token: login.body.accessToken,
    user: login.body.user,
    registerStatus: registration.status,
  };
}

/** Подключение к сокету. resolve({ ok: false }) — сервер отбил рукопожатие. */
function connect(token) {
  return new Promise((resolve) => {
    const socket = io(API, { auth: token ? { token } : {}, reconnection: false });
    const timer = setTimeout(
      () => resolve({ ok: false, socket, message: 'таймаут соединения' }),
      5000,
    );
    socket.on('connect', () => {
      clearTimeout(timer);
      resolve({ ok: true, socket });
    });
    socket.on('connect_error', (error) => {
      clearTimeout(timer);
      resolve({ ok: false, socket, message: error.message });
    });
  });
}

/** Ждём событие сокета (с необязательным фильтром) или null по таймауту. */
function waitForEvent(socket, event, predicate = () => true, ms = 5000) {
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      socket.off(event, handler);
      resolve(null);
    }, ms);
    const handler = (payload) => {
      if (!predicate(payload)) {
        return;
      }
      clearTimeout(timer);
      socket.off(event, handler);
      resolve(payload);
    };
    socket.on(event, handler);
  });
}

const alice = await registerAndLogin('alice');
const bob = await registerAndLogin('bob');
const carol = await registerAndLogin('carol');
const dave = await registerAndLogin('dave');

check('alice и bob зарегистрированы и залогинены', Boolean(alice.token && bob.token));
check(
  'логин не чувствует регистр (ALICE == alice)',
  (await api('POST', '/auth/login', { username: 'ALICE', password: PASSWORD })).status === 201,
);

// --- Смена пароля и удаление аккаунта ---
const changeNoAuth = await api('POST', '/auth/change-password/request');
check(
  'change-password/request без JWT -> 401',
  changeNoAuth.status === 401,
  `код ${changeNoAuth.status}`,
);

const changeBadToken = await api('POST', '/auth/change-password/confirm', {
  token: 'never-issued-token',
  password: 'new-secret-123',
});
check(
  'change-password/confirm с чужим токеном -> 400',
  changeBadToken.status === 400,
  `код ${changeBadToken.status}`,
);

// Смена пароля: 204 если email привязан, 400 с пояснением если нет.
// У тестового пользователя email может остаться от прошлых прогонов.
const changeRequest = await api(
  'POST',
  '/auth/change-password/request',
  undefined,
  alice.token,
);
check(
  'смена пароля: 204 или 400 с пояснением про email',
  changeRequest.status === 204 || changeRequest.status === 400,
  `код ${changeRequest.status}, ${changeRequest.body?.message ?? ''}`,
);

// Удаление аккаунта: нужен пароль
const deleteNoPassword = await api('DELETE', '/users/me', {}, alice.token);
check(
  'DELETE /users/me без пароля -> 400',
  deleteNoPassword.status === 400,
  `код ${deleteNoPassword.status}`,
);

const deleteWrongPassword = await api(
  'DELETE',
  '/users/me',
  { password: 'wrong-password' },
  alice.token,
);
check(
  'DELETE /users/me с неверным паролем -> 400',
  deleteWrongPassword.status === 400,
  `код ${deleteWrongPassword.status}`,
);

const deleteNoAuth = await api('DELETE', '/users/me', { password: 'x' });
check(
  'DELETE /users/me без JWT -> 401',
  deleteNoAuth.status === 401,
  `код ${deleteNoAuth.status}`,
);

// Реальное удаление на отдельном пользователе
const victim = `victim${RUN}`;
await api('POST', '/auth/register', { username: victim, password: 'secret123' });
const victimLogin = await api('POST', '/auth/login', {
  username: victim,
  password: 'secret123',
});
const victimToken = victimLogin.body?.accessToken;
const victimDelete = await api(
  'DELETE',
  '/users/me',
  { password: 'secret123' },
  victimToken,
);
check(
  'DELETE /users/me с верным паролем -> 204',
  victimDelete.status === 204,
  `код ${victimDelete.status}`,
);

const victimLoginAfter = await api('POST', '/auth/login', {
  username: victim,
  password: 'secret123',
});
check(
  'после удаления аккаунта вход невозможен',
  victimLoginAfter.status === 401,
  `код ${victimLoginAfter.status}`,
);

// --- Профиль: GET /users/me (нужен мобилке перед импортом контактов) ---
const meBefore = await api('GET', '/users/me', undefined, alice.token);
check(
  'GET /users/me отдаёт свой профиль',
  meBefore.status === 200 && meBefore.body?.username === alice.user.username,
  `код ${meBefore.status}, username ${meBefore.body?.username}`,
);
// phoneHash может быть задан прошлыми прогонами — проверяем форму ответа,
// а не конкретное значение.
check(
  'GET /users/me содержит поле phoneHash',
  meBefore.status === 200 && 'phoneHash' in (meBefore.body ?? {}),
  `поля: ${Object.keys(meBefore.body ?? {}).join(',')}`,
);

const meNoAuth = await api('GET', '/users/me');
check('GET /users/me без JWT -> 401', meNoAuth.status === 401, `код ${meNoAuth.status}`);

// --- Push-токены: привязка устройства и перепривязка при смене аккаунта ---
// Токен уникален на прогон: в базе могли остаться строки от прошлых запусков.
const deviceToken = `smoke-device-${RUN}-${Date.now()}`;
const aliceTokensBefore = (await api('GET', '/push-tokens', undefined, alice.token)).body;
const bobTokensBefore = (await api('GET', '/push-tokens', undefined, bob.token)).body;

const pushNoAuth = await api('POST', '/push-tokens', { token: deviceToken, platform: 'android' });
check(
  'push: POST /push-tokens без JWT -> 401',
  pushNoAuth.status === 401,
  `код ${pushNoAuth.status}`,
);

const pushFirst = await api(
  'POST',
  '/push-tokens',
  { token: deviceToken, platform: 'android' },
  alice.token,
);
const pushAgain = await api(
  'POST',
  '/push-tokens',
  { token: deviceToken, platform: 'ios' },
  alice.token,
);
const aliceTokensAfter = (await api('GET', '/push-tokens', undefined, alice.token)).body;
check(
  'push: повторная регистрация токена -> 204 и без дубля',
  pushFirst.status === 204 &&
    pushAgain.status === 204 &&
    aliceTokensAfter.length === aliceTokensBefore.length + 1,
  `коды ${pushFirst.status}/${pushAgain.status}, токенов ${aliceTokensBefore.length} -> ${aliceTokensAfter.length}`,
);

const pushRebind = await api(
  'POST',
  '/push-tokens',
  { token: deviceToken, platform: 'android' },
  bob.token,
);
const aliceAfterRebind = (await api('GET', '/push-tokens', undefined, alice.token)).body;
const bobAfterRebind = (await api('GET', '/push-tokens', undefined, bob.token)).body;
check(
  'push: токен перепривязан к новому аккаунту (alice -> bob)',
  pushRebind.status === 204 &&
    aliceAfterRebind.length === aliceTokensBefore.length &&
    bobAfterRebind.length === bobTokensBefore.length + 1,
  `alice ${aliceAfterRebind.length}, bob ${bobAfterRebind.length}`,
);

// Чужой DELETE не должен снять токен у владельца: фильтр token + userId.
const alienDelete = await api('DELETE', '/push-tokens', { token: deviceToken }, alice.token);
const bobAfterAlienDelete = (await api('GET', '/push-tokens', undefined, bob.token)).body;
const ownDelete = await api('DELETE', '/push-tokens', { token: deviceToken }, bob.token);
const bobAfterOwnDelete = (await api('GET', '/push-tokens', undefined, bob.token)).body;
check(
  'push: DELETE снимает только свой токен',
  alienDelete.status === 204 &&
    bobAfterAlienDelete.length === bobTokensBefore.length + 1 &&
    ownDelete.status === 204 &&
    bobAfterOwnDelete.length === bobTokensBefore.length,
  `чужой DELETE ${alienDelete.status}, после своего ${bobAfterOwnDelete.length}`,
);

// --- Восстановление доступа по email ---
// Письмо в CI не уходит (нет MAIL_WEBHOOK_URL), поэтому полный сценарий
// «токен из письма -> новый пароль» проверяется юнит-тестами. Здесь —
// публичный контракт: одинаковый ответ на существующий и неизвестный email,
// привязка почты под JWT, конфликт чужого адреса и отказ по мусорному токену.
const mailUser = `mail_${RUN}`;
const mailUserEmail = `${mailUser}@example.com`;

const registerNoEmail = await api('POST', '/auth/register', {
  username: `noemail_${RUN}`,
  password: PASSWORD,
});
check(
  'регистрация без email проходит (email необязателен)',
  registerNoEmail.status === 201 || registerNoEmail.status === 200,
  `код ${registerNoEmail.status}, ${registerNoEmail.body?.message ?? ''}`,
);

const mailRegister = await api('POST', '/auth/register', {
  username: mailUser,
  password: PASSWORD,
  email: mailUserEmail,
});
check(
  'регистрация с email -> 201',
  mailRegister.status === 201 && mailRegister.body?.username === mailUser,
  `код ${mailRegister.status}`,
);
check(
  'в профиле регистрации нет email/хеша пароля',
  !('email' in (mailRegister.body ?? {})) && !('passwordHash' in (mailRegister.body ?? {})),
  `поля: ${Object.keys(mailRegister.body ?? {}).join(',')}`,
);
const mailLogin = await api('POST', '/auth/login', { username: mailUser, password: PASSWORD });
const mailToken = mailLogin.body?.accessToken;
check(
  'логин нового пользователя с email -> 201 и токен',
  mailLogin.status === 201 && Boolean(mailToken),
  `код ${mailLogin.status}`,
);

const mailLoginByEmail = await api('POST', '/auth/login', {
  username: mailUserEmail,
  password: PASSWORD,
});
check(
  'вход по email (в поле username) -> 201 и токен',
  mailLoginByEmail.status === 201 && Boolean(mailLoginByEmail.body?.accessToken),
  `код ${mailLoginByEmail.status}`,
);

const setEmailNoAuth = await api('PATCH', '/users/me/email', { email: `${mailUser}@example.com` });
check(
  'PATCH /users/me/email без токена -> 401',
  setEmailNoAuth.status === 401,
  `код ${setEmailNoAuth.status}`,
);

const setEmailBad = await api('PATCH', '/users/me/email', { email: 'not-an-email' }, mailToken);
check('PATCH /users/me/email с мусором -> 400', setEmailBad.status === 400, `код ${setEmailBad.status}`);

const newEmail = `updated_${RUN}@example.com`;
const setEmailOk = await api('PATCH', '/users/me/email', { email: newEmail }, mailToken);
check(
  'привязка своего email -> 204 без тела',
  setEmailOk.status === 204 && !setEmailOk.body,
  `код ${setEmailOk.status}, тело: ${JSON.stringify(setEmailOk.body)}`,
);

const setEmailTaken = await api('PATCH', '/users/me/email', { email: newEmail }, carol.token);
check(
  'чужой email привязать нельзя (409)',
  setEmailTaken.status === 409,
  `код ${setEmailTaken.status}, ${setEmailTaken.body?.message ?? ''}`,
);

const forgotKnown = await api('POST', '/auth/forgot-password', { email: newEmail });
const forgotUnknown = await api('POST', '/auth/forgot-password', {
  email: `nobody_${RUN}@example.com`,
});
check(
  'forgot-password: существующий и неизвестный email отвечают одинаково (204)',
  forgotKnown.status === 204 && forgotUnknown.status === 204,
  `коды ${forgotKnown.status}/${forgotUnknown.status}`,
);
const forgotBad = await api('POST', '/auth/forgot-password', { email: 'not-an-email' });
check('forgot-password: мусорный email -> 400', forgotBad.status === 400, `код ${forgotBad.status}`);

const resetBadToken = await api('POST', '/auth/reset-password', {
  token: 'this-token-was-never-issued',
  password: 'new-secret-123',
});
check(
  'reset-password: несуществующий токен -> 400',
  resetBadToken.status === 400,
  `код ${resetBadToken.status}`,
);
const resetShortPassword = await api('POST', '/auth/reset-password', {
  token: 'this-token-was-never-issued',
  password: 'x',
});
check(
  'reset-password: короткий пароль -> 400',
  resetShortPassword.status === 400,
  `код ${resetShortPassword.status}`,
);

// --- Вход по QR-коду (связка «телефон → веб») ---
// Браузер создаёт запрос, телефон (под JWT) подтверждает, браузер забирает
// токен ровно один раз. Секрет не попадает в QR и проверяется при выдаче.
const qrCreate = await api('POST', '/auth/qr/create');
check(
  'qr: создание запроса -> 201 с code/secret/expiresAt',
  qrCreate.status === 201 &&
    typeof qrCreate.body?.code === 'string' &&
    typeof qrCreate.body?.secret === 'string' &&
    typeof qrCreate.body?.expiresAt === 'string',
  `код ${qrCreate.status}`,
);
const qrCode = qrCreate.body?.code;
const qrSecret = qrCreate.body?.secret;

const qrStatusPending = await api(
  'GET',
  `/auth/qr/status?code=${encodeURIComponent(qrCode)}&secret=${encodeURIComponent(qrSecret)}`,
);
check(
  'qr: до подтверждения статус pending',
  qrStatusPending.status === 200 && qrStatusPending.body?.status === 'pending',
  `статус ${qrStatusPending.body?.status}`,
);

const qrStatusWrongSecret = await api(
  'GET',
  `/auth/qr/status?code=${encodeURIComponent(qrCode)}&secret=${'x'.repeat(32)}`,
);
check(
  'qr: чужой secret не даёт токен (expired)',
  qrStatusWrongSecret.status === 200 && qrStatusWrongSecret.body?.status === 'expired',
  `статус ${qrStatusWrongSecret.body?.status}`,
);

const qrApproveNoAuth = await api('POST', '/auth/qr/approve', { code: qrCode });
check(
  'qr: approve без JWT -> 401',
  qrApproveNoAuth.status === 401,
  `код ${qrApproveNoAuth.status}`,
);

const qrApproveUnknown = await api(
  'POST',
  '/auth/qr/approve',
  { code: 'deadbeefdeadbeefdeadbeef' },
  alice.token,
);
check(
  'qr: approve несуществующего кода -> 400',
  qrApproveUnknown.status === 400,
  `код ${qrApproveUnknown.status}`,
);

const qrApprove = await api('POST', '/auth/qr/approve', { code: qrCode }, alice.token);
check('qr: телефон подтвердил вход -> 204', qrApprove.status === 204, `код ${qrApprove.status}`);

const qrApproveAgain = await api('POST', '/auth/qr/approve', { code: qrCode }, alice.token);
check(
  'qr: повторное подтверждение идемпотентно -> 204',
  qrApproveAgain.status === 204,
  `код ${qrApproveAgain.status}`,
);

const qrStatusConfirmed = await api(
  'GET',
  `/auth/qr/status?code=${encodeURIComponent(qrCode)}&secret=${encodeURIComponent(qrSecret)}`,
);
check(
  'qr: браузер забрал токен (confirmed)',
  qrStatusConfirmed.status === 200 &&
    qrStatusConfirmed.body?.status === 'confirmed' &&
    typeof qrStatusConfirmed.body?.accessToken === 'string' &&
    qrStatusConfirmed.body?.user?.username?.toLowerCase() === 'alice',
  `статус ${qrStatusConfirmed.body?.status}, user ${qrStatusConfirmed.body?.user?.username}`,
);

const qrStatusReused = await api(
  'GET',
  `/auth/qr/status?code=${encodeURIComponent(qrCode)}&secret=${encodeURIComponent(qrSecret)}`,
);
check(
  'qr: код одноразовый — повторный опрос даёт expired',
  qrStatusReused.status === 200 && qrStatusReused.body?.status === 'expired',
  `статус ${qrStatusReused.body?.status}`,
);

// --- Чаты: general есть у всех троих ---
const aliceRooms = (await api('GET', '/rooms', undefined, alice.token)).body;
const bobRooms = (await api('GET', '/rooms', undefined, bob.token)).body;
const carolRooms = (await api('GET', '/rooms', undefined, carol.token)).body;
const generalFor = (rooms) => rooms.find((room) => room.type === 'general');

const aliceGeneral = generalFor(aliceRooms);
const bobGeneral = generalFor(bobRooms);
check('у alice в GET /rooms есть general', Boolean(aliceGeneral));
check('у bob в GET /rooms есть general', Boolean(bobGeneral));
check('general у всех один и тот же', aliceGeneral?.id === bobGeneral?.id);
const generalId = aliceGeneral?.id;

// --- Сокет без токена не подключается ---
const anon = await connect(undefined);
check('сокет без токена не коннектится', !anon.ok, anon.message ?? 'ПОДКЛЮЧИЛСЯ');

const aliceSocket = await connect(alice.token);
const bobSocket = await connect(bob.token);
check('сокет с токеном подключается', aliceSocket.ok && bobSocket.ok);

if (aliceSocket.ok) {
  // Джойнимся по id комнаты — так же, как это будет делать веб.
  aliceSocket.socket.emit('room:join', generalId);
  bobSocket.socket.emit('room:join', generalId);
  await sleep(300);
}

// --- Alice пишет в general по сокету ---
const text = `smoke run ${RUN}`;
if (aliceSocket.ok) {
  aliceSocket.socket.emit('message:send', { roomId: generalId, text });
  const delivered = await waitForEvent(
    bobSocket.socket,
    'message:new',
    (message) => message.text === text,
  );
  check('bob получил сообщение alice по сокету', delivered !== null);
  check(
    'в message:new есть authorUsername',
    delivered?.authorUsername === alice.user.username,
    `authorUsername=${delivered?.authorUsername}`,
  );
}

// --- Bob читает историю general по HTTP ---
const history = await api('GET', `/rooms/${generalId}/messages?limit=100`, undefined, bob.token);
const mine = Array.isArray(history.body.messages)
  ? history.body.messages.find((message) => message.text === text)
  : undefined;
check('сообщение alice есть в истории general у bob', Boolean(mine), `код ${history.status}`);
check(
  'у сообщения в истории есть authorUsername',
  mine?.authorUsername === alice.user.username,
  `authorUsername=${mine?.authorUsername}`,
);

// --- Личка alice-bob закрыта от третьего лица ---
const direct = await api('POST', '/rooms/direct', { username: 'BOB' }, alice.token);
check(
  'личка alice-bob создана (поиск собеседника без регистра)',
  direct.status === 201,
  `код ${direct.status}`,
);
const directId = direct.body?.id;

const carolHistory = await api('GET', `/rooms/${directId}/messages`, undefined, carol.token);
check(
  'третий юзер не читает историю лички (403)',
  carolHistory.status === 403,
  `код ${carolHistory.status}`,
);
const carolDirect = await api('GET', `/rooms/${directId}`, undefined, carol.token);
check(
  'третий юзер не открывает саму личку (403)',
  carolDirect.status === 403,
  `код ${carolDirect.status}`,
);
check(
  'в списке чатов carol нет лички alice-bob',
  !(Array.isArray(carolRooms) && carolRooms.some((room) => room.id === directId)),
);

const addThird = await api(
  'POST',
  `/rooms/${directId}/members`,
  { username: 'carol' },
  alice.token,
);
check('третьего в личку добавить нельзя (403)', addThird.status === 403, `код ${addThird.status}`);

// --- Повторный POST /rooms/direct возвращает тот же чат ---
const directAgain = await api('POST', '/rooms/direct', { username: 'bob' }, alice.token);
check(
  'повторный POST /rooms/direct вернул ту же комнату',
  directAgain.status === 201 && directAgain.body?.id === directId,
  `код ${directAgain.status}, ${directAgain.body?.id === directId ? 'id совпал' : 'id другой'}`,
);
const directSelf = await api('POST', '/rooms/direct', { username: 'alice' }, alice.token);
check(
  'личку с самим собой не создать (400)',
  directSelf.status === 400,
  `код ${directSelf.status}`,
);
const directGhost = await api('POST', '/rooms/direct', { username: 'nobody-here' }, alice.token);
check(
  'личка с несуществующим юзером -> 404',
  directGhost.status === 404,
  `код ${directGhost.status}`,
);

// --- Список чатов для UI: peer, lastMessage и порядок ---
const aliceRoomsAfter = (await api('GET', '/rooms', undefined, alice.token)).body;
const directInList = Array.isArray(aliceRoomsAfter)
  ? aliceRoomsAfter.find((room) => room.id === directId)
  : undefined;
check('после лички у alice в GET /rooms есть этот чат', Boolean(directInList));
check(
  'у лички в списке peer.username = bob (без регистра)',
  directInList?.peer?.username?.toLowerCase() === 'bob',
  `peer=${JSON.stringify(directInList?.peer)}`,
);
check('у general в списке peer = null', generalFor(aliceRoomsAfter)?.peer === null);

const generalInList = generalFor(aliceRoomsAfter);
check(
  'lastMessage у general не пустой после сообщения alice',
  generalInList?.lastMessage?.text === text,
  `lastMessage=${JSON.stringify(generalInList?.lastMessage?.text)}`,
);
check(
  'в lastMessage есть authorUsername',
  generalInList?.lastMessage?.authorUsername?.toLowerCase() === 'alice',
  `authorUsername=${generalInList?.lastMessage?.authorUsername}`,
);

// --- Порядок чатов: проверяем правило целиком, а не разовый снимок ---
// Правило: чаты с сообщениями выше пустых, внутри каждой группы — от новых к старым.
// Не опираемся на «какой именно чат оказался пустым»: база могла достаться непустой.
const chatList = Array.isArray(aliceRoomsAfter) ? aliceRoomsAfter : [];
const lastChatWithMessage = chatList.findLastIndex((room) => room.lastMessage);
const firstEmptyChat = chatList.findIndex((room) => !room.lastMessage);
check(
  'чаты с сообщениями идут выше чатов без сообщений',
  chatList.length > 0 && (firstEmptyChat === -1 || lastChatWithMessage < firstEmptyChat),
  `порядок: ${chatList.map((room) => (room.lastMessage ? 'с сообщением' : 'пусто')).join(',')}`,
);
check(
  'чаты с сообщениями от новых к старым',
  chatsInOrder(chatList, (room) => room.lastMessage?.createdAt),
  `даты: ${chatList
    .map((room) => room.lastMessage?.createdAt)
    .filter(Boolean)
    .join(', ')}`,
);
check(
  'пустые чаты от новых к старым',
  chatsInOrder(chatList, (room) => (room.lastMessage ? null : room.createdAt)),
);

// --- Новый чат у второго собеседника: пустой, но с peer ---
const daveDirect = await api('POST', '/rooms/direct', { username: 'dave' }, alice.token);
check('вторая личка создалась', daveDirect.status === 201, `код ${daveDirect.status}`);
check(
  'у только что созданной лички lastMessage = null',
  daveDirect.body?.lastMessage === null,
  `lastMessage=${JSON.stringify(daveDirect.body?.lastMessage)}`,
);

const daveRooms = (await api('GET', '/rooms', undefined, dave.token)).body;
const daveRoom = Array.isArray(daveRooms)
  ? daveRooms.find((room) => room.id === daveDirect.body?.id)
  : undefined;
check(
  'у второго собеседника в личке peer = alice',
  daveRoom?.peer?.username?.toLowerCase() === 'alice',
  `peer=${JSON.stringify(daveRoom?.peer)}`,
);

// --- Непрочитанные: чужое считается, своё — нет, /read обнуляет ---
// Заходим обоими сокетами в личку, bob пишет — у alice должен появиться счётчик.
aliceSocket.socket.emit('room:join', directId);
bobSocket.socket.emit('room:join', directId);
// Сбрасываем отметку прочтения у bob: сообщения из прошлых прогонов не должны
// попадать в его счётчик, иначе проверка «своё не считается» недетерминирована.
await api('POST', `/rooms/${directId}/read`, undefined, bob.token);
const unreadText = `unread run ${RUN}`;
const waitUnread = waitForEvent(
  aliceSocket.socket,
  'message:new',
  (m) => m.roomId === directId && m.text === unreadText,
);
bobSocket.socket.emit('message:send', { roomId: directId, text: unreadText });
const unreadDelivered = await waitUnread;
check('сообщение bob дошло до alice в личке', Boolean(unreadDelivered));

const roomsUnread = (await api('GET', '/rooms', undefined, alice.token)).body;
const unreadRoom = Array.isArray(roomsUnread)
  ? roomsUnread.find((room) => room.id === directId)
  : undefined;
check(
  'чужое сообщение даёт unreadCount >= 1',
  typeof unreadRoom?.unreadCount === 'number' && unreadRoom.unreadCount >= 1,
  `unread=${unreadRoom?.unreadCount}`,
);

const bobRoomsUnread = (await api('GET', '/rooms', undefined, bob.token)).body;
const bobUnreadRoom = Array.isArray(bobRoomsUnread)
  ? bobRoomsUnread.find((room) => room.id === directId)
  : undefined;
check(
  'своё сообщение не считается непрочитанным',
  bobUnreadRoom?.unreadCount === 0,
  `unread=${bobUnreadRoom?.unreadCount}`,
);

const markRead = await api('POST', `/rooms/${directId}/read`, undefined, alice.token);
check('POST /rooms/:id/read -> 204', markRead.status === 204, `код ${markRead.status}`);
const roomsAfterRead = (await api('GET', '/rooms', undefined, alice.token)).body;
const readRoom = Array.isArray(roomsAfterRead)
  ? roomsAfterRead.find((room) => room.id === directId)
  : undefined;
check('после отметки unreadCount = 0', readRoom?.unreadCount === 0, `unread=${readRoom?.unreadCount}`);

const markReadNoAuth = await api('POST', `/rooms/${directId}/read`);
check('POST /rooms/:id/read без токена -> 401', markReadNoAuth.status === 401, `код ${markReadNoAuth.status}`);
const markReadStranger = await api('POST', `/rooms/${directId}/read`, undefined, carol.token);
check('отметить чужой чат прочитанным нельзя (403)', markReadStranger.status === 403, `код ${markReadStranger.status}`);

// --- Ответы и редактирование (в отдельной группе, чтобы не пачкать личку) ---
const rtGroup = await api(
  'POST',
  '/rooms/group',
  { name: `reply ${RUN}`, memberUsernames: ['bob'] },
  alice.token,
);
const rtRoomId = rtGroup.body?.id;
check(
  'группа для проверки ответов создана',
  rtGroup.status === 201 && Boolean(rtRoomId),
  `код ${rtGroup.status}`,
);

if (rtRoomId) {
  aliceSocket.socket.emit('room:join', rtRoomId);
  bobSocket.socket.emit('room:join', rtRoomId);
  await sleep(150);

  const baseText = `base run ${RUN}`;
  const basePromise = waitForEvent(
    bobSocket.socket,
    'message:new',
    (m) => m.roomId === rtRoomId && m.text === baseText,
  );
  aliceSocket.socket.emit('message:send', { roomId: rtRoomId, text: baseText });
  const baseMsg = await basePromise;
  check('базовое сообщение доставлено', baseMsg !== null);

  if (baseMsg) {
    const editedText = `edited run ${RUN}`;
    const updatedPromise = waitForEvent(
      bobSocket.socket,
      'message:updated',
      (m) => m.id === baseMsg.id,
    );
    const edited = await api(
      'PATCH',
      `/rooms/${rtRoomId}/messages/${baseMsg.id}`,
      { text: editedText },
      alice.token,
    );
    check('PATCH своего сообщения -> 200', edited.status === 200, `код ${edited.status}`);
    check('в ответе есть editedAt', Boolean(edited.body?.editedAt));
    const updated = await updatedPromise;
    check(
      'bob получил message:updated с новым текстом',
      updated !== null && updated.text === editedText,
      `text=${updated?.text}`,
    );

    const foreignEdit = await api(
      'PATCH',
      `/rooms/${rtRoomId}/messages/${baseMsg.id}`,
      { text: 'hack' },
      bob.token,
    );
    check(
      'чужое сообщение редактировать нельзя (403)',
      foreignEdit.status === 403,
      `код ${foreignEdit.status}`,
    );

    const badEdit = await api(
      'PATCH',
      `/rooms/${rtRoomId}/messages/${baseMsg.id}`,
      { text: '' },
      alice.token,
    );
    check('пустой текст при правке -> 400', badEdit.status === 400, `код ${badEdit.status}`);

    const replyText = `reply run ${RUN}`;
    const replyPromise = waitForEvent(
      bobSocket.socket,
      'message:new',
      (m) => m.roomId === rtRoomId && m.text === replyText,
    );
    aliceSocket.socket.emit('message:send', {
      roomId: rtRoomId,
      text: replyText,
      replyToId: baseMsg.id,
    });
    const replied = await replyPromise;
    check('ответ на сообщение доставлен по сокету', replied !== null);
    check(
      'у ответа сохранён снимок цитаты (id и автор)',
      replied?.replyTo?.id === baseMsg.id &&
        replied?.replyTo?.authorUsername === alice.user.username,
      JSON.stringify(replied?.replyTo),
    );
  }

  const cleanupGroup = await api('DELETE', `/rooms/${rtRoomId}`, undefined, alice.token);
  check('группа для ответов удалена (204)', cleanupGroup.status === 204, `код ${cleanupGroup.status}`);
}

// --- Групповые чаты ---
const noAuthGroup = await api('POST', '/rooms/group', { name: 'x', memberUsernames: [] });
check('создание группы без токена -> 401', noAuthGroup.status === 401, `код ${noAuthGroup.status}`);

const badGroup = await api('POST', '/rooms/group', { name: '   ', memberUsernames: [] }, alice.token);
check('группа с пустым названием -> 400', badGroup.status === 400, `код ${badGroup.status}`);

const groupName = `Группа ${RUN}`;
const group = await api(
  'POST',
  '/rooms/group',
  { name: groupName, memberUsernames: ['bob', 'dave', 'nosuchuser'] },
  alice.token,
);
check('группа создана -> 201', group.status === 201, `код ${group.status}`);
check('тип группы = group', group.body?.type === 'group', `type=${group.body?.type}`);
check('название группы сохранено', group.body?.name === groupName, `name=${group.body?.name}`);
check('у группы нет peer', group.body?.peer === null, `peer=${JSON.stringify(group.body?.peer)}`);
const groupId = group.body?.id;

const groupMembers = await api('GET', `/rooms/${groupId}/members`, undefined, alice.token);
const memberNames = Array.isArray(groupMembers.body)
  ? groupMembers.body.map((m) => m.username?.toLowerCase())
  : [];
check(
  'в группе 3 участника (alice, bob, dave)',
  groupMembers.status === 200 && groupMembers.body.length === 3,
  `код ${groupMembers.status}, всего ${memberNames.length}: ${memberNames.join(',')}`,
);
check('несуществующий username молча пропущен', !memberNames.includes('nosuchuser'));
check(
  'владелец группы — alice',
  groupMembers.body.find((m) => m.username?.toLowerCase() === 'alice')?.role === 'owner',
);

const bobRoomsGroup = await api('GET', '/rooms', undefined, bob.token);
check(
  'bob видит группу в списке',
  Array.isArray(bobRoomsGroup.body) && bobRoomsGroup.body.some((r) => r.id === groupId),
);

const bobAdd = await api('POST', `/rooms/${groupId}/members`, { username: 'carol' }, bob.token);
check('не владелец не может добавлять в группу (403)', bobAdd.status === 403, `код ${bobAdd.status}`);

const ownerAdd = await api('POST', `/rooms/${groupId}/members`, { username: 'carol' }, alice.token);
check('владелец добавляет carol -> 201', ownerAdd.status === 201, `код ${ownerAdd.status}`);
const carolRoomsGroup = await api('GET', '/rooms', undefined, carol.token);
check(
  'carol видит группу после добавления',
  Array.isArray(carolRoomsGroup.body) && carolRoomsGroup.body.some((r) => r.id === groupId),
);

// Сообщение в группу через сокет: bob шлёт, alice получает.
bobSocket.socket.emit('room:join', groupId);
aliceSocket.socket.emit('room:join', groupId);
const groupText = `групповое ${RUN}`;
const waitGroup = waitForEvent(
  aliceSocket.socket,
  'message:new',
  (m) => m.roomId === groupId && m.text === groupText,
);
bobSocket.socket.emit('message:send', { roomId: groupId, text: groupText });
const gotGroup = await waitGroup;
check('сообщение в группе доходит до alice', Boolean(gotGroup));
check('автор группового сообщения — bob', gotGroup?.authorUsername?.toLowerCase() === 'bob');

// Переименование: только владелец.
const renameByMember = await api('PATCH', `/rooms/${groupId}`, { name: 'Hack' }, bob.token);
check('переименовать группу может только владелец (403)', renameByMember.status === 403, `код ${renameByMember.status}`);
const renamed = await api('PATCH', `/rooms/${groupId}`, { name: `Переименовано ${RUN}` }, alice.token);
check('владелец переименовал группу -> 200', renamed.status === 200, `код ${renamed.status}`);
check('новое имя применилось', renamed.body?.name === `Переименовано ${RUN}`);

// Выход из группы: carol уходит сама.
const carolLeave = await api('DELETE', `/rooms/${groupId}/members/${carol.user.id}`, undefined, carol.token);
check('участник выходит из группы -> 204', carolLeave.status === 204, `код ${carolLeave.status}`);
const carolRoomsAfterLeave = await api('GET', '/rooms', undefined, carol.token);
check(
  'после выхода группы нет у carol',
  Array.isArray(carolRoomsAfterLeave.body) && !carolRoomsAfterLeave.body.some((r) => r.id === groupId),
);
const carolGroupAccess = await api('GET', `/rooms/${groupId}`, undefined, carol.token);
check('вышедший не читает группу (403)', carolGroupAccess.status === 403, `код ${carolGroupAccess.status}`);

// Удаление группы: только владелец.
const groupDeleteByMember = await api('DELETE', `/rooms/${groupId}`, undefined, bob.token);
check('удалить группу может только владелец (403)', groupDeleteByMember.status === 403, `код ${groupDeleteByMember.status}`);
const groupDeleted = await api('DELETE', `/rooms/${groupId}`, undefined, alice.token);
check('владелец удалил группу -> 204', groupDeleted.status === 204, `код ${groupDeleted.status}`);

// --- Поиск людей ---
const foundBob = await api('GET', '/users?q=bo', undefined, alice.token);
const foundList = Array.isArray(foundBob.body) ? foundBob.body : [];
check(
  'GET /users?q=bo находит bob',
  foundBob.status === 200 && foundList.some((u) => u.username?.toLowerCase() === 'bob'),
  `код ${foundBob.status}, найдено ${foundList.length}`,
);
check(
  'в поиске нет самой alice',
  !foundList.some((u) => u.username?.toLowerCase() === 'alice'),
  `найдено: ${foundList.map((u) => u.username).join(',') || '—'}`,
);
check(
  'в поиске только публичные поля (id, username, avatarUrl — без хеша пароля)',
  foundList.every(
    (u) =>
      Object.keys(u).every((k) => ['id', 'username', 'avatarUrl'].includes(k)) &&
      !!u.id &&
      !!u.username,
  ),
);
const searchNoAuth = await api('GET', '/users?q=bo');
check(
  'поиск без токена не работает (401)',
  searchNoAuth.status === 401,
  `код ${searchNoAuth.status}`,
);
const tooShort = await api('GET', '/users?q=a', undefined, alice.token);
check('GET /users?q=a -> 400', tooShort.status === 400, `код ${tooShort.status}`);
const tooShortSpaces = await api('GET', '/users?q=%20a%20', undefined, alice.token);
check(
  'GET /users?q=" a " -> 400 (trim)',
  tooShortSpaces.status === 400,
  `код ${tooShortSpaces.status}`,
);
const noQuery = await api('GET', '/users', undefined, alice.token);
check('GET /users без q -> 400', noQuery.status === 400, `код ${noQuery.status}`);

// --- Телефоны и импорт контактов ---
// Телефон в открытом виде не хранится: клиент и сервер считают один и тот же
// sha256 от contactHashInput() из shared. Ниже проверяем именно этот контракт.
const digit = (source) => source.toString().padStart(10, '9').slice(-10);
const aliceDigits = digit(`9${RUN}000`);
const bobDigits = digit(`9${RUN}111`);
const alicePhone = `+7${aliceDigits}`;
const bobPhone = `+7${bobDigits}`;
const hashOf = (phone) => createHash('sha256').update(contactHashInput(phone)).digest('hex');
const aliceHash = hashOf(alicePhone);
const bobHash = hashOf(bobPhone);
const unknownHash = hashOf(`+7${digit(`9${RUN}999`)}`);
const formatRu = (digits) =>
  `+7 (${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6, 8)}-${digits.slice(8)}`;

// Пользователь без телефона: импорт контактов должен требовать свой номер.
// Отдельный аккаунт на прогон, чтобы не зависеть от прошлых запусков.
const noPhoneUser = await registerAndLogin(`nophone_${RUN}`);

const setPhoneNoAuth = await api('PATCH', '/users/me/phone', { phone: alicePhone });
check(
  'PATCH /users/me/phone без токена -> 401',
  setPhoneNoAuth.status === 401,
  `код ${setPhoneNoAuth.status}`,
);

const contactsWithoutPhone = await api(
  'POST',
  '/users/contacts',
  { hashes: [aliceHash] },
  noPhoneUser.token,
);
check(
  'импорт контактов без своего телефона -> 400',
  contactsWithoutPhone.status === 400,
  `код ${contactsWithoutPhone.status}, ${contactsWithoutPhone.body?.message ?? ''}`,
);

const invalidPhone = await api('PATCH', '/users/me/phone', { phone: '12345' }, alice.token);
check('некорректный телефон -> 400', invalidPhone.status === 400, `код ${invalidPhone.status}`);

const setAlicePhone = await api(
  'PATCH',
  '/users/me/phone',
  { phone: formatRu(aliceDigits) },
  alice.token,
);
check(
  'alice задала телефон (204, без тела)',
  setAlicePhone.status === 204 && !setAlicePhone.body,
  `код ${setAlicePhone.status}, тело: ${JSON.stringify(setAlicePhone.body)}`,
);
check(
  'PATCH /users/me/phone не отдаёт телефон/хэш',
  !JSON.stringify(setAlicePhone.body).match(/\+7|phoneHash/i),
);

const setAlicePhoneAgain = await api(
  'PATCH',
  '/users/me/phone',
  { phone: `8 ${aliceDigits.slice(0, 3)} ${aliceDigits.slice(3, 6)} ${aliceDigits.slice(6)}` },
  alice.token,
);
check(
  'повторная запись того же номера в другом формате -> 204',
  setAlicePhoneAgain.status === 204,
  `код ${setAlicePhoneAgain.status}`,
);

const setBobPhone = await api('PATCH', '/users/me/phone', { phone: bobPhone }, bob.token);
check('bob задал телефон', setBobPhone.status === 204, `код ${setBobPhone.status}`);

const phoneTaken = await api('PATCH', '/users/me/phone', { phone: alicePhone }, carol.token);
check(
  'чужой номер привязать нельзя (409)',
  phoneTaken.status === 409,
  `код ${phoneTaken.status}, ${phoneTaken.body?.message ?? ''}`,
);

const contactsFound = await api('POST', '/users/contacts', { hashes: [aliceHash] }, bob.token);
check(
  'bob нашёл alice по хэшу её телефона',
  contactsFound.status === 200 &&
    Array.isArray(contactsFound.body) &&
    contactsFound.body.some((u) => u.id === alice.user.id && u.username === alice.user.username),
  `код ${contactsFound.status}, найдено ${Array.isArray(contactsFound.body) ? contactsFound.body.length : '—'}`,
);
check(
  'в ответе только публичные поля (id, username, avatarUrl — без телефона и хэша)',
  Array.isArray(contactsFound.body) &&
    contactsFound.body.every(
      (u) =>
        Object.keys(u).every((k) => ['id', 'username', 'avatarUrl'].includes(k)) &&
        !!u.id &&
        !!u.username,
    ),
);

const contactsDedup = await api(
  'POST',
  '/users/contacts',
  { hashes: [aliceHash, aliceHash.toUpperCase()] },
  bob.token,
);
check(
  'дубли и верхний регистр hex не дублируют ответ',
  contactsDedup.status === 200 &&
    Array.isArray(contactsDedup.body) &&
    contactsDedup.body.filter((u) => u.id === alice.user.id).length === 1,
  `код ${contactsDedup.status}, найдено ${Array.isArray(contactsDedup.body) ? contactsDedup.body.length : '—'}`,
);

const contactsUnknown = await api('POST', '/users/contacts', { hashes: [unknownHash] }, bob.token);
check(
  'чужой (незарегистрированный) номер -> пустой ответ',
  contactsUnknown.status === 200 &&
    Array.isArray(contactsUnknown.body) &&
    contactsUnknown.body.length === 0,
  `код ${contactsUnknown.status}, найдено ${Array.isArray(contactsUnknown.body) ? contactsUnknown.body.length : '—'}`,
);

const contactsSelf = await api(
  'POST',
  '/users/contacts',
  { hashes: [bobHash, aliceHash] },
  bob.token,
);
check(
  'свой хэш не возвращает себя',
  contactsSelf.status === 200 &&
    Array.isArray(contactsSelf.body) &&
    !contactsSelf.body.some((u) => u.id === bob.user.id) &&
    contactsSelf.body.some((u) => u.id === alice.user.id),
  `код ${contactsSelf.status}, найдено ${contactsSelf.body?.map?.((u) => u.username).join(',') ?? '—'}`,
);

const contactsEmpty = await api('POST', '/users/contacts', { hashes: [] }, bob.token);
check('пустой hashes -> 400', contactsEmpty.status === 400, `код ${contactsEmpty.status}`);

const contactsBadHash = await api('POST', '/users/contacts', { hashes: ['not-a-hash'] }, bob.token);
check('невалидный хэш -> 400', contactsBadHash.status === 400, `код ${contactsBadHash.status}`);

const contactsTooMany = await api(
  'POST',
  '/users/contacts',
  { hashes: Array.from({ length: 1001 }, () => aliceHash) },
  bob.token,
);
check(
  'больше 1000 хэшей за раз -> 400',
  contactsTooMany.status === 400,
  `код ${contactsTooMany.status}`,
);

const contactsNoAuth = await api('POST', '/users/contacts', { hashes: [aliceHash] });
check(
  'POST /users/contacts без токена -> 401',
  contactsNoAuth.status === 401,
  `код ${contactsNoAuth.status}`,
);

// --- Контакты аккаунта (GET/POST /contacts) ---
// Их сохраняет мобильное приложение после поиска по телефонной книге,
// чтобы те же люди были видны в вебе. Мерж идемпотентен, список — только id+username.
const contactsListNoAuth = await api('GET', '/contacts');
check(
  'GET /contacts без токена -> 401',
  contactsListNoAuth.status === 401,
  `код ${contactsListNoAuth.status}`,
);

const contactsSyncNoAuth = await api('POST', '/contacts', { userIds: [bob.user.id] });
check(
  'POST /contacts без токена -> 401',
  contactsSyncNoAuth.status === 401,
  `код ${contactsSyncNoAuth.status}`,
);

const contactsBadBody = await api('POST', '/contacts', { userIds: ['not-a-uuid'] }, alice.token);
check(
  'POST /contacts с мусорным id -> 400',
  contactsBadBody.status === 400,
  `код ${contactsBadBody.status}`,
);

const contactsSync = await api('POST', '/contacts', { userIds: [bob.user.id] }, alice.token);
check(
  'POST /contacts сохраняет контакт -> 204 без тела',
  contactsSync.status === 204 && !contactsSync.body,
  `код ${contactsSync.status}, тело: ${JSON.stringify(contactsSync.body)}`,
);

const contactsSyncAgain = await api(
  'POST',
  '/contacts',
  { userIds: [bob.user.id, bob.user.id] },
  alice.token,
);
const aliceContacts = (await api('GET', '/contacts', undefined, alice.token)).body;
check(
  'повторная синхронизация и дубли id не создают дублей',
  contactsSyncAgain.status === 204 &&
    Array.isArray(aliceContacts) &&
    aliceContacts.filter((u) => u.id === bob.user.id).length === 1,
  `контактов: ${Array.isArray(aliceContacts) ? aliceContacts.length : '—'}`,
);
check(
  'в /contacts только публичные поля (id, username, avatarUrl)',
  Array.isArray(aliceContacts) &&
    aliceContacts.every(
      (u) =>
        Object.keys(u).every((k) => ['id', 'username', 'avatarUrl'].includes(k)) &&
        !!u.id &&
        !!u.username,
    ),
);

const contactsSelfOnly = await api('POST', '/contacts', { userIds: [alice.user.id] }, alice.token);
const aliceContactsAfterSelf = (await api('GET', '/contacts', undefined, alice.token)).body;
check(
  'себя в контакты не добавляем',
  contactsSelfOnly.status === 204 &&
    Array.isArray(aliceContactsAfterSelf) &&
    !aliceContactsAfterSelf.some((u) => u.id === alice.user.id),
);

const contactsGhost = await api(
  'POST',
  '/contacts',
  { userIds: ['00000000-0000-4000-8000-000000000000'] },
  alice.token,
);
check(
  'несуществующий id молча игнорируется -> 204',
  contactsGhost.status === 204,
  `код ${contactsGhost.status}`,
);

const carolContacts = (await api('GET', '/contacts', undefined, carol.token)).body;
check(
  'контакты не утекают к другому аккаунту',
  Array.isArray(carolContacts) && !carolContacts.some((u) => u.id === bob.user.id),
  `у carol контактов: ${Array.isArray(carolContacts) ? carolContacts.length : '—'}`,
);

check(
  'в профиле после логина нет phoneHash',
  !('phoneHash' in alice.user),
  `поля: ${Object.keys(alice.user).join(',')}`,
);

// --- Удаление чата: правила доступа и последствия ---
// Берём личку alice-dave и спрашиваем у API, кто в ней владелец: после
// предыдущих прогонов комнату мог создать другой, и полагаться на «создал
// значит владелец» нельзя.
const doomedId = daveDirect.body?.id;
const doomedMembers = (await api('GET', `/rooms/${doomedId}/members`, undefined, alice.token)).body;
const sessionOf = new Map([alice, bob, carol, dave].map((session) => [session.user.id, session]));
const ownerOfDoomed = Array.isArray(doomedMembers)
  ? doomedMembers.find((member) => member.role === 'owner')
  : undefined;
const guestOfDoomed = Array.isArray(doomedMembers)
  ? doomedMembers.find((member) => member.role !== 'owner')
  : undefined;
const ownerSession = sessionOf.get(ownerOfDoomed?.userId);
const guestSession = sessionOf.get(guestOfDoomed?.userId);
check(
  'у лички двое участника: владелец и обычный',
  Boolean(ownerSession && guestSession),
  `владелец: ${ownerOfDoomed?.username}, второй: ${guestOfDoomed?.username}`,
);

// Негативные проверки выполняются ДО удаления участником: как только личка
// в мягком удалении, чужак получит 404 (комната не найдена), а не 403.
const deleteAsStranger = await api('DELETE', `/rooms/${doomedId}`, undefined, carol.token);
check(
  'чужую личку удалить нельзя (403)',
  deleteAsStranger.status === 403,
  `код ${deleteAsStranger.status}`,
);
const deleteGeneral = await api('DELETE', `/rooms/${generalId}`, undefined, alice.token);
check(
  'общий чат удалять нельзя (403)',
  deleteGeneral.status === 403,
  `код ${deleteGeneral.status}`,
);
const deleteUnknown = await api(
  'DELETE',
  '/rooms/00000000-0000-4000-8000-000000000000',
  undefined,
  alice.token,
);
check(
  'удаление несуществующего чата -> 404',
  deleteUnknown.status === 404,
  `код ${deleteUnknown.status}`,
);
const deleteNotUuid = await api('DELETE', '/rooms/not-a-uuid', undefined, alice.token);
check('удаление по не-UUID -> 400', deleteNotUuid.status === 400, `код ${deleteNotUuid.status}`);

const hasRoom = async (session, id) =>
  (await api('GET', '/rooms', undefined, session.token)).body.some((room) => room.id === id);
check(
  'после неудачных попыток личка осталась у обоих участников',
  (await hasRoom(ownerSession, doomedId)) && (await hasRoom(guestSession, doomedId)),
);

// Удалить личку может любой её участник, не только владелец: иначе фронту
// пришлось бы выходить через members, оставляя у владельца «мёртвую личку».
// Оба участника сидят в сокет-комнате: ждём room:deleted у обоих.
const daveSocket = await connect(dave.token);
check('сокет dave подключается', daveSocket.ok, daveSocket.message ?? '');
const ownerSocket = ownerSession.user.id === dave.user.id ? daveSocket : aliceSocket;
const guestSocket = guestSession.user.id === dave.user.id ? daveSocket : aliceSocket;
if (ownerSocket.ok && guestSocket.ok) {
  ownerSocket.socket.emit('room:join', doomedId);
  guestSocket.socket.emit('room:join', doomedId);
  await sleep(300);
}

// --- Фаза 4b: вложения, поиск, реакции, пересылка, редактирование ---
const upload = await api('POST', '/attachments', {
  name: 'smoke.txt',
  mime: 'text/plain',
  data: Buffer.from('smoke attachment').toString('base64'),
}, alice.token);
check('POST /attachments -> 201/200', upload.status === 201 || upload.status === 200, `код ${upload.status}`);
const attachmentId = upload.body?.id;
check('attachment имеет id и url', typeof attachmentId === 'string' && typeof upload.body?.url === 'string');

const attachMsgText = `file-${RUN}`;
const attachPromise = waitForEvent(aliceSocket.socket, 'message:new', (p) => p?.text === attachMsgText);
aliceSocket.socket.emit('message:send', { roomId: generalId, text: attachMsgText, attachmentId });
const attachMsg = await attachPromise;
check('сообщение с вложением дошло', attachMsg?.attachment?.id === attachmentId, `attachment=${attachMsg?.attachment?.id ?? 'нет'}`);

const searchRes = await api('GET', `/messages/search?q=${encodeURIComponent(`file-${RUN}`)}`, undefined, alice.token);
const searchList = Array.isArray(searchRes.body) ? searchRes.body : [];
check('GET /messages/search находит сообщение', searchRes.status === 200 && searchList.some((m) => m.id === attachMsg?.id), `код ${searchRes.status}, найдено=${searchList.length}`);
const searchNoAuth2 = await api('GET', `/messages/search?q=${encodeURIComponent(`file-${RUN}`)}`);
check('поиск сообщений без токена -> 401', searchNoAuth2.status === 401, `код ${searchNoAuth2.status}`);

const reactionRes = await api('POST', `/rooms/${generalId}/messages/${attachMsg?.id}/reactions`, { emoji: '👍' }, alice.token);
check('POST reaction -> 200/201', reactionRes.status === 200 || reactionRes.status === 201, `код ${reactionRes.status}`);
const reacted = reactionRes.body;
check('реакция сохранена', Array.isArray(reacted?.reactions) && reacted.reactions.some((r) => r.emoji === '👍' && (r.count ?? (r.userIds?.length ?? 0)) >= 1), `reactions=${JSON.stringify(reacted?.reactions ?? [])}`);
const reactionDel = await api('DELETE', `/rooms/${generalId}/messages/${attachMsg?.id}/reactions/${encodeURIComponent('👍')}`, undefined, alice.token);
check('DELETE reaction -> 200', reactionDel.status === 200, `код ${reactionDel.status}`);

const forwardRes = await api('POST', `/rooms/${generalId}/messages/${attachMsg?.id}/forward`, { toRoomId: directId }, alice.token);
check('POST forward -> 201/200', forwardRes.status === 201 || forwardRes.status === 200, `код ${forwardRes.status}`);
check('пересланное сообщение имеет forwardedFrom', forwardRes.body?.forwardedFrom?.id === attachMsg?.id, `forwardedFrom=${forwardRes.body?.forwardedFrom?.id ?? 'нет'}`);

const editRes = await api('PATCH', `/rooms/${generalId}/messages/${attachMsg?.id}`, { text: `file-${RUN}-edited` }, alice.token);
check('PATCH edit -> 200', editRes.status === 200, `код ${editRes.status}`);
check('сообщение отредактировано', editRes.body?.text === `file-${RUN}-edited` && !!editRes.body?.editedAt, `text=${editRes.body?.text ?? 'нет'}`);

// Подписываемся ДО удаления: событие уходит в момент DELETE,
// и слушатель должен висеть заранее.
const deletedForOwnerPromise =
  ownerSocket.ok && guestSocket.ok
    ? waitForEvent(
        ownerSocket.socket,
        'room:deleted',
        (payload) => payload?.roomId === doomedId,
      )
    : Promise.resolve(null);
const deletedForGuestPromise =
  ownerSocket.ok && guestSocket.ok
    ? waitForEvent(
        guestSocket.socket,
        'room:deleted',
        (payload) => payload?.roomId === doomedId,
      )
    : Promise.resolve(null);
const deleteAsPeer = await api('DELETE', `/rooms/${doomedId}`, undefined, guestSession.token);
check(
  'участник не владелец может удалить личку (204)',
  deleteAsPeer.status === 204,
  `код ${deleteAsPeer.status}`,
);
const deletedForOwner = await deletedForOwnerPromise;
const deletedForGuest = await deletedForGuestPromise;
check('удаливший получил room:deleted', deletedForOwner?.roomId === doomedId);
check(
  'второй участник получил room:deleted без перезагрузки',
  deletedForGuest?.roomId === doomedId,
);
check(
  'удалённая личка пропала из списка у обоих',
  !(await hasRoom(ownerSession, doomedId)) && !(await hasRoom(guestSession, doomedId)),
  `у ${ownerOfDoomed?.username} и ${guestOfDoomed?.username} её нет`,
);
check(
  'удалённая личка больше не открывается (404)',
  (await api('GET', `/rooms/${doomedId}`, undefined, ownerSession.token)).status === 404,
);
// Второй участник начинает личку заново: удалённая комната не воскресает.
const reopens = await api(
  'POST',
  '/rooms/direct',
  { username: guestOfDoomed?.username },
  ownerSession.token,
);
check(
  'после удаления личка создаётся заново (новый id)',
  reopens.status === 201 && reopens.body?.id !== doomedId,
  `код ${reopens.status}`,
);

for (const connection of [aliceSocket, bobSocket, anon, daveSocket]) {
  connection.socket?.close();
}

console.log(`\nAPI: ${API} | прогон: ${RUN}`);
console.log(`==== ${passed} passed, ${failures.length} failed ====`);
if (failures.length > 0) {
  console.log(`не прошли: ${failures.join('; ')}`);
}
process.exit(failures.length > 0 ? 1 : 0);
