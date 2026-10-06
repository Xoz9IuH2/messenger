/**
 * Простейший эмиттер: уведомляет подписчиков, что сокет готов.
 * Нужен, потому что connectSocket может завершиться позже, чем
 * компоненты попробуют подписаться на события.
 */
type Listener = () => void;

const listeners = new Set<Listener>();

export function onSocketReady(fn: Listener): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export function emitSocketReady(): void {
  listeners.forEach((fn) => {
    try {
      fn();
    } catch {
      // один упавший слушатель не должен ронять остальных
    }
  });
}