import { io } from 'socket.io-client';

const token = process.argv[2];
if (!token) {
  console.error('Передай токен: node scripts/ws-test.mjs <token>');
  process.exit(1);
}

const socket = io('http://localhost:3000', { auth: { token } });

socket.on('connect', () => {
  console.log('Подключились как', socket.id);
  socket.emit('room:join', 'general');
  socket.emit('message:send', { roomId: 'general', text: 'Привет из скрипта!' });
});

socket.on('message:new', (msg) => {
  console.log('Новое сообщение:', msg);
});

socket.on('disconnect', (reason) => {
  console.log('Отключились:', reason);
});