import { useEffect, useRef } from 'react';
import { getSocket } from '../lib/socket';
import { onSocketReady } from '../lib/socket-events';
import { getUser } from '../lib/auth-storage';
import { getActiveChat } from '../lib/active-chat';
import { WsEvents, type Message } from '@messenger/shared';
import { useNotificationSound } from './useNotificationSound';

export function useGlobalChatEvents() {
  const { play } = useNotificationSound();
  const myIdRef = useRef<string | null>(null);

  useEffect(() => {
    (async () => {
      const me = await getUser<{ id: string }>();
      myIdRef.current = me?.id ?? null;
    })();
  }, []);

  useEffect(() => {
    let detach: (() => void) | null = null;

    const tryAttach = () => {
      if (detach) return;
      const socket = getSocket();
      if (!socket) return;

      const handler = (m: Message) => {
        // своё сообщение — тихо
        if (myIdRef.current && m.authorId === myIdRef.current) return;
        // этот чат сейчас открыт — тихо (мы видим сообщение)
        if (getActiveChat() === m.roomId) return;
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