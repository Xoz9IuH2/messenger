import { useCallback, useEffect, useRef, useState } from 'react';
import { apiRequest } from '../lib/api';
import { getSocket } from '../lib/socket';
import { onSocketReady } from '../lib/socket';
import { getToken, getUser } from '../lib/auth-storage';
import { errorMessage } from '../lib/error-message';
import { setActiveChat } from '../lib/active-chat';
import {
  RoomType,
  WsEvents,
  type Message,
  type MessagePage,
  type Room,
  type RoomDeletedPayload,
  type SendMessagePayload,
  type WsError,
} from '@messenger/shared';

export interface ChatPreview {
  id: string;
  initials: string;
  name: string;
  preview: string;
  time: string;
  isGroup: boolean;
  justUpdated?: boolean;
}

export interface ChatMessage {
  id: string;
  text: string;
  time: string;
  outgoing: boolean;
  authorUsername: string;
  date?: string;
}

export interface ChatState {
  chats: ChatPreview[];
  rooms: Room[];
  activeRoom: Room | null;
  loading: boolean;
  error: string | null;
  setActiveRoom: (room: Room | null) => void;
  reload: (silent?: boolean, highlightRoomId?: string) => Promise<void>;
}

function toInitials(source: string): string {
  const parts = source.split(/[\s_.-]+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

function roomToPreview(room: Room, justUpdated = false): ChatPreview {
  const isPrivate = room.type === 'private';

  const name = isPrivate
    ? room.peer?.username ?? 'Личка'
    : room.name ?? 'Чат';

  const preview = room.lastMessage?.text ?? 'Нет сообщений';

  const time = room.lastMessage
    ? formatPreviewTime(room.lastMessage.createdAt)
    : '';

  return {
    id: room.id,
    initials: toInitials(name),
    name,
    preview,
    time,
    isGroup: !isPrivate,
    justUpdated,
  };
}

function formatPreviewTime(iso: string): string {
  const d = new Date(iso);
  const now = new Date();
  const sameDay =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();

  if (sameDay) {
    return `${d.getHours().toString().padStart(2, '0')}:${d
      .getMinutes()
      .toString()
      .padStart(2, '0')}`;
  }
  return d.toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit' });
}

function formatTime(iso: string): string {
  const d = new Date(iso);
  return `${d.getHours().toString().padStart(2, '0')}:${d
    .getMinutes()
    .toString()
    .padStart(2, '0')}`;
}

function toChatMessage(m: Message, myUserId: string): ChatMessage {
  return {
    id: m.id,
    text: m.text,
    time: formatTime(m.createdAt),
    outgoing: m.authorId === myUserId,
    authorUsername: m.authorUsername,
  };
}

// --- Список чатов (глобальный, живёт в ChatsProvider) ---

export function useChats(): ChatState {
  const [chats, setChats] = useState<ChatPreview[]>([]);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [activeRoom, setActiveRoom] = useState<Room | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const joinedRooms = useRef<Set<string>>(new Set());
  const roomsRef = useRef<Room[]>([]);
  const activeRoomRef = useRef<Room | null>(null);
  useEffect(() => {
    roomsRef.current = rooms;
    activeRoomRef.current = activeRoom;
  }, [rooms, activeRoom]);
  const highlightTimers = useRef<Map<string, ReturnType<typeof setTimeout>>>(
    new Map(),
  );

  const load = useCallback(
    async (silent = false, highlightRoomId?: string) => {
      if (!silent) setLoading(true);
      setError(null);
      try {
        const token = await getToken();
        if (!token) {
          setChats([]);
          setRooms([]);
          setError('Нужно войти');
          return;
        }
        const list = await apiRequest<Room[]>('/rooms', { token });
        const visible = list.filter(
          (r) => !(r.type === 'private' && r.peer === null),
        );
        setRooms(visible);
        setChats(
          visible.map((r) => roomToPreview(r, r.id === highlightRoomId)),
        );

        const socket = getSocket();
        if (socket) {
          for (const room of visible) {
            if (!joinedRooms.current.has(room.id)) {
              socket.emit(WsEvents.RoomJoin, room.id);
              joinedRooms.current.add(room.id);
            }
          }
        }
      } catch (e: unknown) {
        console.log(
          '[useChats] load error:',
          errorMessage(e, 'Не удалось загрузить чаты'),
        );
        setError(errorMessage(e, 'Не удалось загрузить чаты'));
        setChats([]);
        setRooms([]);
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [],
  );

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    let detach: (() => void) | null = null;

    const tryAttach = () => {
      if (detach) return;
      const socket = getSocket();
      if (!socket) return;

      const handler = (m: Message) => {
        if (!joinedRooms.current.has(m.roomId)) {
          socket.emit(WsEvents.RoomJoin, m.roomId);
          joinedRooms.current.add(m.roomId);
        }

        load(true, m.roomId);

        const existing = highlightTimers.current.get(m.roomId);
        if (existing) clearTimeout(existing);

        const timer = setTimeout(() => {
          setChats((prev) =>
            prev.map((c) =>
              c.id === m.roomId ? { ...c, justUpdated: false } : c,
            ),
          );
          highlightTimers.current.delete(m.roomId);
        }, 2000);

        highlightTimers.current.set(m.roomId, timer);
      };

      socket.on(WsEvents.MessageNew, handler);

      // Комнату удалили: чистим список без перезагрузки.
      // Если была открыта — уходим в general или первый живой чат.
      const onDeleted = (payload: RoomDeletedPayload) => {
        const rest = roomsRef.current.filter((room) => room.id !== payload.roomId);
        setRooms(rest);
        setChats((prev) => prev.filter((chat) => chat.id !== payload.roomId));
        joinedRooms.current.delete(payload.roomId);
        socket.emit(WsEvents.RoomLeave, payload.roomId);
        if (activeRoomRef.current?.id === payload.roomId) {
          setActiveRoom(
            rest.find((room) => room.type === RoomType.General) ?? rest[0] ?? null,
          );
        }
      };

      socket.on(WsEvents.RoomDeleted, onDeleted);

      detach = () => {
        socket.off(WsEvents.MessageNew, handler);
        socket.off(WsEvents.RoomDeleted, onDeleted);
        detach = null;
      };
    };

    tryAttach();
    const unsub = onSocketReady(tryAttach);

    return () => {
      unsub();
      detach?.();
      highlightTimers.current.forEach((t) => clearTimeout(t));
      highlightTimers.current.clear();
    };
  }, [load]);

  return {
    chats,
    rooms,
    activeRoom,
    loading,
    error,
    setActiveRoom,
    reload: load,
  };
}

// --- Открытый чат: история + сокет ---

export function useChatMessages(chatId: string) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [chat, setChat] = useState<Room | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const socketRef = useRef<ReturnType<typeof getSocket>>(null);

  useEffect(() => {
    let mounted = true;

    setActiveChat(chatId);

    let handleNew: ((m: Message) => void) | null = null;
    let handleError: ((err: WsError) => void) | null = null;
    let handleDeleted: ((payload: RoomDeletedPayload) => void) | null = null;

    (async () => {
      setLoading(true);
      setError(null);
      try {
        const token = await getToken();
        if (!token) throw new Error('Нужно войти');

        const me = await getUser<{ id: string }>();
        const myId = me?.id ?? '';

        const room = await apiRequest<Room>(`/rooms/${chatId}`, { token });
        if (!mounted) return;
        setChat(room);

        const page = await apiRequest<MessagePage>(
          `/rooms/${chatId}/messages?limit=50`,
          { token },
        );
        if (!mounted) return;
        setMessages(page.messages.map((m) => toChatMessage(m, myId)));

        const socket = getSocket();
        if (!socket) throw new Error('Сокет не подключён');
        socketRef.current = socket;
        socket.emit(WsEvents.RoomJoin, chatId);

        handleNew = (m: Message) => {
          if (!mounted || m.roomId !== chatId) return;
          setMessages((prev) => [...prev, toChatMessage(m, myId)]);
        };

        handleError = (err: WsError) => {
          if (!mounted) return;
          setError(err.message);
        };

        // Открытую личку удалили: показываем, что чата больше нет.
        handleDeleted = (payload: RoomDeletedPayload) => {
          if (!mounted || payload.roomId !== chatId) return;
          setMessages([]);
          setChat(null);
          setError('Чат удалён собеседником');
        };

        socket.on(WsEvents.MessageNew, handleNew);
        socket.on(WsEvents.Error, handleError);
        socket.on(WsEvents.RoomDeleted, handleDeleted);
      } catch (e: unknown) {
        if (mounted) setError(errorMessage(e, 'Не удалось открыть чат'));
      } finally {
        if (mounted) setLoading(false);
      }
    })();

    return () => {
      mounted = false;
      setActiveChat(null);

      const socket = socketRef.current;
      if (socket) {
        if (handleNew) socket.off(WsEvents.MessageNew, handleNew);
        if (handleError) socket.off(WsEvents.Error, handleError);
        if (handleDeleted) socket.off(WsEvents.RoomDeleted, handleDeleted);
      }
    };
  }, [chatId]);

  const sendMessage = (text: string) => {
    const socket = socketRef.current;
    if (!socket) {
      console.warn('[chat] socket not connected');
      return;
    }
    const payload: SendMessagePayload = { roomId: chatId, text };
    socket.emit(WsEvents.MessageSend, payload);
  };

  return { messages, chat, loading, error, sendMessage };
}