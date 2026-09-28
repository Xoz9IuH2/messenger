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
  const registration = await api('POST', '/auth/register', { username, password: PASSWORD });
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

check('alice и bob зарегистрированы и залогинены', Boolean(alice.token && bob.token));
check(
  'логин не чувствует регистр (ALICE == alice)',
  (await api('POST', '/auth/login', { username: 'ALICE', password: PASSWORD })).status === 201,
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

for (const connection of [aliceSocket, bobSocket, anon]) {
  connection.socket?.close();
}

console.log(`\nAPI: ${API} | прогон: ${RUN}`);
console.log(`==== ${passed} passed, ${failures.length} failed ====`);
if (failures.length > 0) {
  console.log(`не прошли: ${failures.join('; ')}`);
}
process.exit(failures.length > 0 ? 1 : 0);
