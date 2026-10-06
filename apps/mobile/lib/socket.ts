import { io, Socket } from 'socket.io-client';
import { WS_URL } from './config';
import { emitSocketReady } from './socket-events';

let socket: Socket | null = null;

/**
 * Создаёт сокет один раз на всё приложение.
 * Повторные вызовы возвращают тот же объект — иначе подписчики
 * останутся на старом socket'е, а события будут приходить в новый.
 */
export function connectSocket(token: string): Socket {
  if (socket) return socket;

  socket = io(WS_URL, {
    auth: { token },
    transports: ['websocket'],
    autoConnect: true,
  });

  socket.on('connect', () => {
    console.log('[socket] connected', socket?.id);
    emitSocketReady();
  });

  socket.on('connect_error', (err) => {
    console.log('[socket] error', err.message);
  });

  socket.on('disconnect', () => {
    console.log('[socket] disconnected');
  });

  return socket;
}

export function getSocket(): Socket | null {
  return socket;
}

export function disconnectSocket() {
  if (!socket) return;
  socket.removeAllListeners();
  socket.disconnect();
  socket = null;
}