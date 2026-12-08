/**
 * Ручная проверка сокета: логин -> берём general из GET /rooms -> заходим по id.
 *
 * Запуск (сервер должен быть поднят):
 *   node apps/api/scripts/ws-test.mjs <username> <password>
 *   node apps/api/scripts/ws-test.mjs alice secret123
 *
 * Раньше скрипт джойнился в строку "general", но комната — это UUID,
 * поэтому подписка не срабатывала.
 */
import { io } from 'socket.io-client';

const API_URL = process.env.API_URL ?? 'http://localhost:3000';
const PASSWORD = 'secret123';

const username = process.argv[2] ?? 'alice';
const password = process.argv[3] ?? PASSWORD;

async function api(method, path, body, token) {
  const response = await fetch(`${API_URL}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await response.text();
  try {
    return { status: response.status, body: JSON.parse(text) };
  } catch {
    return { status: response.status, body: text };
  }
}

// Пользователя может не быть — регистрируем и продолжаем.
const registration = await api('POST', '/auth/register', {
  username,
  password,
  email: `${username}@example.com`,
});
console.log(`register ${username} -> ${registration.status}`);

const login = await api('POST', '/auth/login', { username, password });
if (login.status !== 201) {
  console.error(`Не удалось залогиниться: ${login.status} ${JSON.stringify(login.body)}`);
  process.exit(1);
}
const { accessToken, user } = login.body;
console.log(`Залогинились как ${user.username}`);

const rooms = await api('GET', '/rooms', undefined, accessToken);
if (rooms.status !== 200) {
  console.error(`Не удалось получить список чатов: ${rooms.status}`);
  process.exit(1);
}

const general = rooms.body.find((room) => room.type === 'general');
if (!general) {
  console.error('В списке чатов нет general');
  process.exit(1);
}
console.log(`general: ${general.name} (${general.id})`);

const socket = io(API_URL, { auth: { token: accessToken } });

socket.on('connect', () => {
  console.log(`Подключились как ${socket.id}`);
  // Джойнимся по id комнаты, а не по названию.
  socket.emit('room:join', general.id);
  console.log('Отправили room:join');
  setTimeout(() => {
    socket.emit('message:send', { roomId: general.id, text: 'Привет из скрипта!' });
  }, 300);
});

socket.on('message:new', (message) => {
  console.log('Новое сообщение:', message);
  socket.close();
  process.exit(0);
});

socket.on('chat:error', (error) => {
  console.error('Ошибка от сервера:', error);
  process.exit(1);
});

socket.on('connect_error', (error) => {
  console.error('Не удалось подключиться:', error.message);
  process.exit(1);
});

socket.on('disconnect', (reason) => {
  if (reason !== 'io client disconnect') {
    console.log('Отключились:', reason);
    process.exit(1);
  }
});

// Страховка: если за 10 секунд нечего не пришло — это тоже провал.
setTimeout(async () => {
  console.error('Ответ от сервера так и не пришёл');
  const history = await api('GET', `/rooms/${general.id}/messages?limit=5`, undefined, accessToken);
  console.log('История чата (последние 5):', history.status, history.body);
  process.exit(1);
}, 10_000);
