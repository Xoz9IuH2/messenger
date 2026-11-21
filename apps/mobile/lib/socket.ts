import { io, Socket } from 'socket.io-client';
import { WS_URL } from './config';

type Listener = () => void;
const listeners = new Set<Listener>();

let socket: Socket | null = null;

export function connectSocket(token: string): Socket {
  if (socket) return socket;

  socket = io(WS_URL, {
    auth: { token },
    autoConnect: true,
  });

  socket.on('connect', () => {
    if (__DEV__) console.log('[socket] connected', socket?.id);
    emitSocketReady();
  });

  socket.on('connect_error', (err) => {
    if (__DEV__) console.log('[socket] error', err.message);
  });

  socket.on('disconnect', () => {
    if (__DEV__) console.log('[socket] disconnected');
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

export function onSocketReady(fn: Listener): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

function emitSocketReady(): void {
  listeners.forEach((fn) => {
    try {
      fn();
    } catch {
      // ignore
    }
  });
}