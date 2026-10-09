import { useEffect, useRef } from 'react';
import { WsEvents, type Message } from '@messenger/shared';
import { getSocket, onSocketReady } from '../lib/socket';
import { getUser as getStoredUser } from '../lib/session';
import { useChats } from '../lib/chats-context';
import { useNotificationSound } from './useNotificationSound';

/**
 * Глобальный слушатель сообщений:
 * - играет звук, если сообщение не от меня;
 * - НЕ играет, если открыт этот чат (я уже вижу сообщение).
 */
export function useGlobalChatEvents() {
  const { play } = useNotificationSound();
  const { activeRoom } = useChats();
  const activeRoomIdRef = useRef<string | null>(null);
  const myIdRef = useRef<string | null>(null);

  useEffect(() => {
    const me = getStoredUser();
    myIdRef.current = me?.id ?? null;
  }, []);

  useEffect(() => {
    activeRoomIdRef.current = activeRoom?.id ?? null;
  }, [activeRoom]);

  useEffect(() => {
    let detach: (() => void) | null = null;

    const tryAttach = () => {
      if (detach) return;
      const socket = getSocket();
      if (!socket) return;

      const handler = (m: Message) => {
        if (myIdRef.current && m.authorId === myIdRef.current) return;
        if (activeRoomIdRef.current === m.roomId) return;
        play();
      };

      socket.on(WsEvents.MessageNew, handler);

      detach = () => {
        socket.off(WsEvents.MessageNew, handler);
        detach = null;
      };
    };

    tryAttach();
    const unsub = onSocketReady(tryAttach);

    return () => {
      unsub();
      detach?.();
    };
  }, [play]);
}