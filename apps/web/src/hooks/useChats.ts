import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  Message,
  MessagePage,
  Room,
  RoomDeletedPayload,
  WsError,
} from '@messenger/shared';
import { RoomType, WsEvents } from '@messenger/shared';
import { apiRequest } from '../lib/api';
import { getSocket, onSocketReady } from '../lib/socket';
import { getUser as getStoredUser } from '../lib/session';

export interface ChatState {
  rooms: Room[];
  activeRoom: Room | null;
  loading: boolean;
  error: string | null;
  setActiveRoom: (room: Room | null) => void;
  reload: (preferredId?: string) => Promise<Room | null>;
}

export function useChats(): ChatState {
  const [rooms, setRooms] = useState<Room[]>([]);
  const [activeRoom, setActiveRoom] = useState<Room | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const activeRoomIdRef = useRef<string | null>(null);
  const joinedRooms = useRef<Set<string>>(new Set());
  const roomsRef = useRef<Room[]>([]);
  useEffect(() => {
    roomsRef.current = rooms;
  }, [rooms]);

  const load = useCallback(async (preferredId?: string) => {
    try {
      const list = await apiRequest<Room[]>('/rooms/');
      setRooms(list);
      const next =
        list.find((r) => r.id === preferredId) ??
        list.find((r) => r.id === activeRoomIdRef.current) ??
        null;
      setActiveRoom(next);
      setError(null);

      const socket = getSocket();
      if (socket) {
        for (const room of list) {
          if (!joinedRooms.current.has(room.id)) {
            socket.emit(WsEvents.RoomJoin, room.id);
            joinedRooms.current.add(room.id);
          }
        }
      }

      return next;
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Не удалось загрузить чаты',
      );
      setRooms([]);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    let detach: (() => void) | null = null;

    const tryAttach = () => {
      if (detach) return;
      const socket = getSocket();
      if (!socket) return;

      const handler = (msg: Message) => {
        setRooms((prev) => {
          const next = prev.map((room) =>
            room.id === msg.roomId
              ? {
                  ...room,
                  lastMessage: {
                    id: msg.id,
                    text: msg.text,
                    createdAt: msg.createdAt,
                    authorUsername: msg.authorUsername,
                  },
                }
              : room,
          );
          return [...next].sort((a, b) => {
            const aTime = a.lastMessage?.createdAt ?? a.createdAt;
            const bTime = b.lastMessage?.createdAt ?? b.createdAt;
            return new Date(bTime).getTime() - new Date(aTime).getTime();
          });
        });
      };

      const onErr = (err: WsError) => setError(err.message);

      // Комнату удалили (кем-то из участников): чистим список без перезагрузки.
      // Если была открыта — переключаемся на general или первый живой чат.
      const onDeleted = (payload: RoomDeletedPayload) => {
        const rest = roomsRef.current.filter((room) => room.id !== payload.roomId);
        setRooms(rest);
        joinedRooms.current.delete(payload.roomId);
        socket.emit(WsEvents.RoomLeave, payload.roomId);
        if (activeRoomIdRef.current === payload.roomId) {
          setActiveRoom(
            rest.find((room) => room.type === RoomType.General) ?? rest[0] ?? null,
          );
        }
      };

      socket.on(WsEvents.MessageNew, handler);
      socket.on(WsEvents.RoomDeleted, onDeleted);
      socket.on(WsEvents.Error, onErr);

      detach = () => {
        socket.off(WsEvents.MessageNew, handler);
        socket.off(WsEvents.RoomDeleted, onDeleted);
        socket.off(WsEvents.Error, onErr);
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

  useEffect(() => {
    activeRoomIdRef.current = activeRoom?.id ?? null;
    const socket = getSocket();
    if (socket?.connected && activeRoom) {
      socket.emit(WsEvents.RoomJoin, activeRoom.id);
    }
  }, [activeRoom]);

  return {
    rooms,
    activeRoom,
    loading,
    error,
    setActiveRoom,
    reload: load,
  };
}

export interface UseChatMessages {
  messages: Message[];
  loading: boolean;
  error: string | null;
  send: (text: string) => void;
}

export function useChatMessages(roomId: string | null): UseChatMessages {
  const [messages, setMessages] = useState<Message[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const socketRef = useRef<ReturnType<typeof getSocket>>(null);

  useEffect(() => {
    if (!roomId) {
      setMessages([]);
      setLoading(false);
      return;
    }

    let mounted = true;
    let handleNew: ((m: Message) => void) | null = null;
    let detachSocket: (() => void) | null = null;

    (async () => {
      setLoading(true);
      setError(null);
      try {
        getStoredUser();

        const page = await apiRequest<MessagePage>(
          `/rooms/${roomId}/messages`,
        );
        if (!mounted) return;
        setMessages(page.messages);

        const attach = () => {
          const socket = getSocket();
          if (!socket) return false;

          socketRef.current = socket;
          socket.emit(WsEvents.RoomJoin, roomId);

          handleNew = (m: Message) => {
            if (!mounted || m.roomId !== roomId) return;
            setMessages((prev) => [...prev.slice(-499), m]);
          };

          socket.on(WsEvents.MessageNew, handleNew);

          detachSocket = () => {
            const s = socketRef.current;
            if (s && handleNew) {
              s.off(WsEvents.MessageNew, handleNew);
            }
            detachSocket = null;
          };

          return true;
        };

        // Если сокет ещё не подключён — ждём через onSocketReady
        if (!attach()) {
          const unsub = onSocketReady(() => {
            if (!mounted) return;
            attach();
          });
          detachSocket = () => {
            unsub();
            const s = socketRef.current;
            if (s && handleNew) {
              s.off(WsEvents.MessageNew, handleNew);
            }
            detachSocket = null;
          };
        }
      } catch (err) {
        if (mounted)
          setError(
            err instanceof Error ? err.message : 'Не удалось открыть чат',
          );
      } finally {
        if (mounted) setLoading(false);
      }
    })();

    return () => {
      mounted = false;
      if (detachSocket) detachSocket();
    };
  }, [roomId]);

  const send = useCallback(
    (text: string) => {
      if (!roomId) return;
      const socket = socketRef.current;
      if (!socket || !socket.connected) {
        console.warn('[chat] socket not connected');
        return;
      }
      socket.emit(WsEvents.MessageSend, { roomId, text });
    },
    [roomId],
  );

  return { messages, loading, error, send };
}