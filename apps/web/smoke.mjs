import { spawn } from 'node:child_process';
import { once } from 'node:events';
import assert from 'node:assert/strict';
import { io } from 'socket.io-client';

const url = 'http://127.0.0.1:3107';
const server = spawn(process.execPath, ['../api/dist/main.js'], {
  // Валидация окружения требует JWT_SECRET длиной от 16 символов.
  env: { ...process.env, PORT: '3107', JWT_SECRET: 'smoke-secret-0123456789' },
  stdio: 'inherit',
});
const clients = [];

async function request(path, { method = 'GET', token, body } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const response = await fetch(`${url}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await response.text();
  const data = text ? JSON.parse(text) : null;
  return { status: response.status, data };
}

async function registerAndLogin(username) {
  const register = await request('/auth/register', {
    method: 'POST',
    body: { username, password: 'secret12', email: `${username}@example.com` },
  });
  assert.equal(register.status, 201, `register ${username}`);
  const login = await request('/auth/login', {
    method: 'POST',
    body: { username, password: 'secret12' },
  });
  assert.equal(login.status, 201, `login ${username}`);
  assert.ok(login.data.accessToken);
  assert.equal(login.data.user.username, username);
  return login.data;
}

try {
  let ready = false;
  for (let attempt = 0; attempt < 60; attempt++) {
    if (server.exitCode !== null) throw new Error('API exited before startup');
    try {
      const response = await fetch(`${url}/health`);
      if (response.ok) { ready = true; break; }
    } catch { /* Wait for the owned server to start. */ }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  assert.ok(ready, 'API startup timed out');

  const alice = await registerAndLogin('alice');
  const bob = await registerAndLogin('bob');
  const carol = await registerAndLogin('carol');
  const duplicate = await request('/auth/register', {
    method: 'POST',
    body: { username: 'Alice', password: 'secret12', email: 'alice-dupe@example.com' },
  });
  assert.equal(duplicate.status, 409);

  const aliceRooms = await request('/rooms', { token: alice.accessToken });
  assert.equal(aliceRooms.status, 200);
  const general = aliceRooms.data.find((room) => room.type === 'general');
  assert.ok(general?.id);
  const bobRooms = await request('/rooms', { token: bob.accessToken });
  assert.ok(bobRooms.data.some((room) => room.id === general.id));

  const guest = io(url, { transports: ['websocket'], autoConnect: false });
  const guestError = once(guest, 'connect_error', { signal: AbortSignal.timeout(5000) }).catch(() => null);
  guest.connect();
  const disconnected = await Promise.race([
    once(guest, 'disconnect', { signal: AbortSignal.timeout(5000) }).then(() => 'disconnect'),
    guestError.then((value) => (value ? 'error' : 'timeout')),
  ]);
  assert.ok(disconnected === 'disconnect' || disconnected === 'error', 'guest must not stay connected');
  guest.disconnect();

  for (const session of [alice, bob]) {
    const client = io(url, {
      transports: ['websocket'],
      autoConnect: false,
      auth: { token: session.accessToken },
    });
    clients.push(client);
    const connected = once(client, 'connect', { signal: AbortSignal.timeout(5000) });
    client.connect();
    await connected;
    client.emit('room:join', general.id);
  }
  await new Promise((resolve) => setTimeout(resolve, 200));
  const received = once(clients[1], 'message:new', { signal: AbortSignal.timeout(5000) });
  clients[0].emit('message:send', { roomId: general.id, text: 'hello' });
  const [message] = await received;
  assert.equal(message.text, 'hello');
  assert.equal(message.roomId, general.id);
  assert.equal(message.authorId, alice.user.id);
  assert.equal(message.authorUsername, 'alice');

  const history = await request(`/rooms/${general.id}/messages`, { token: bob.accessToken });
  assert.equal(history.status, 200);
  assert.ok(history.data.messages.some((item) => item.id === message.id));

  const roomsAfter = await request('/rooms', { token: alice.accessToken });
  const generalAfter = roomsAfter.data.find((room) => room.id === general.id);
  assert.equal(generalAfter.lastMessage.text, 'hello');
  assert.equal(generalAfter.lastMessage.authorUsername, 'alice');

  const direct = await request('/rooms/direct', {
    method: 'POST',
    token: alice.accessToken,
    body: { username: 'BOB' },
  });
  assert.equal(direct.status, 201);
  assert.equal(direct.data.peer.username, 'bob');
  const forbidden = await request(`/rooms/${direct.data.id}/messages`, { token: carol.accessToken });
  assert.equal(forbidden.status, 403);
  const addThird = await request(`/rooms/${direct.data.id}/members`, {
    method: 'POST',
    token: alice.accessToken,
    body: { username: 'carol' },
  });
  assert.equal(addThird.status, 403);

  const found = await request('/users?q=bo', { token: alice.accessToken });
  assert.equal(found.status, 200);
  assert.ok(found.data.some((item) => item.username === 'bob'));
  assert.ok(!found.data.some((item) => item.username === 'alice'));
  const tooShort = await request('/users?q=a', { token: alice.accessToken });
  assert.equal(tooShort.status, 400);

  console.log('PASS auth, rooms, search, history and two-client chat');
  const response = await fetch(`${url}/crypto/markets`, { signal: AbortSignal.timeout(15000) });
  if (response.status === 503) {
    console.log('Crypto provider unavailable (503); live rates not verified');
  } else {
    assert.equal(response.status, 200);
    const data = await response.json();
    assert.ok(data.coins.length > 0);
    console.log(`PASS crypto: ${data.coins.length} coins`);
  }
} finally {
  for (const client of clients) client.disconnect();
  server.kill();
}
