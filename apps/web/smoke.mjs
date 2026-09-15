/* global process, fetch, setTimeout, AbortSignal, console */
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import assert from 'node:assert/strict';
import { io } from 'socket.io-client';

const url = 'http://127.0.0.1:3107';
const server = spawn(process.execPath, ['../api/dist/main.js'], {
  env: { ...process.env, PORT: '3107' },
  stdio: 'inherit',
});
const clients = [];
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
  for (let i = 0; i < 2; i++) {
    const client = io(url, { transports: ['websocket'], autoConnect: false });
    clients.push(client);
    const connected = once(client, 'connect', { signal: AbortSignal.timeout(5000) });
    client.connect();
    await connected;
    client.emit('room:join', 'smoke');
  }
  await new Promise((resolve) => setTimeout(resolve, 200));
  const received = once(clients[1], 'message:new', { signal: AbortSignal.timeout(5000) });
  clients[0].emit('message:send', { roomId: 'smoke', text: 'hello' });
  const [message] = await received;
  assert.equal(message.text, 'hello');
  assert.equal(message.roomId, 'smoke');
  console.log('PASS health and two-client chat');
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
