import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import {
  PresenceStatus,
  WsEvents,
  type ChatPresencePayload,
} from '@messenger/shared';
import { getSocket, onSocketReady } from './socket';

/** Карта «комната → пользователь → в сети ли он». */
type PresenceMap = Record<string, Record<string, boolean>>;

export interface PresenceState {
  /** Онлайн ли пользователь в конкретном чате (для личек — собеседник). */
  isOnline: (roomId: string | null | undefined, userId: string | null | undefined) => boolean;
}

const PresenceContext = createContext<PresenceState | null>(null);

/**
 * Присутствие — общий слушатель `presence:update` на весь интерфейс.
 *
 * Событие приходит только тем, кто зашёл в сокет-комнату; веб при загрузке
 * заходит во все свои чаты, поэтому получает и snapshot, и дальнейшие смены
 * статуса. Для комнаты, о которой данных ещё нет, считаем всех офлайн.
 */
export function PresenceProvider({ children }: { children: ReactNode }) {
  const [map, setMap] = useState<PresenceMap>({});

  useEffect(() => {
    let detach: (() => void) | null = null;

    const tryAttach = () => {
      if (detach) return;
      const socket = getSocket();
      if (!socket) return;

      const handler = (payload: ChatPresencePayload) => {
        const online = payload.status === PresenceStatus.Online;
        setMap((prev) => {
          const room = prev[payload.roomId] ?? {};
          // Не дёргаем состояние, если статус не изменился — иначе лишние
          // ре-рендеры на каждый реконнект.
          if (room[payload.userId] === online) return prev;
          return { ...prev, [payload.roomId]: { ...room, [payload.userId]: online } };
        });
      };

      socket.on(WsEvents.Presence, handler);

      detach = () => {
        socket.off(WsEvents.Presence, handler);
        detach = null;
      };
    };

    tryAttach();
    const unsub = onSocketReady(tryAttach);

    return () => {
      unsub();
      detach?.();
    };
  }, []);

  const isOnline = useCallback<PresenceState['isOnline']>(
    (roomId, userId) => {
      if (!roomId || !userId) return false;
      return map[roomId]?.[userId] === true;
    },
    [map],
  );

  return (
    <PresenceContext.Provider value={{ isOnline }}>
      {children}
    </PresenceContext.Provider>
  );
}

export function usePresence(): PresenceState {
  const ctx = useContext(PresenceContext);
  if (!ctx) throw new Error('usePresence must be used within <PresenceProvider>');
  return ctx;
}
