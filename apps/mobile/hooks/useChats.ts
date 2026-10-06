import { useCallback, useEffect, useRef, useState } from 'react';
import { apiRequest } from '../lib/api';
import { getSocket } from '../lib/socket';
import { onSocketReady } from '../lib/socket-events';
import { getToken, getUser } from '../lib/auth-storage';
import {
  WsEvents,
  type Message,
  type MessagePage,
  type Room,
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
}

export interface ChatMessage {
  id: string;
  text: string;
  time: string;
  outgoing: boolean;
  authorUsername: string;
  date?: string;
}

function toInitials(source: string): string {
  const parts = source.split(/[\s_.-]+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

function roomToPreview(room: Room): ChatPreview {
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

export function useChats() {
  const [chats, setChats] = useState<ChatPreview[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Храним ID комнат, в которые вошли, чтобы не дублировать join
  const joinedRooms = useRef<Set<string>>(new Set());

  const load = useCallback(async (silent = false) => {
    console.log('[useChats] load start, silent:', silent);
    if (!silent) setLoading(true);
    setError(null);
    try {
      const token = await getToken();
      if (!token) {
        setChats([]);
        setError('Нужно войти');
        return;
      }
      const rooms = await apiRequest<Room[]>('/rooms', { token });
      console.log(
        '[useChats] rooms from server:',
        rooms.map((r) => ({
          id: r.id,
          type: r.type,
          peer: r.peer?.username,
          lastMessage: r.lastMessage?.text,
        })),
      );
      const visible = rooms.filter(
        (r) => !(r.type === 'private' && r.peer === null),
      );
      console.log('[useChats] visible after filter:', visible.length);
      setChats(visible.map(roomToPreview));

      // Подписываемся на все комнаты, чтобы получать message:new
      const socket = getSocket();
      if (socket) {
        for (const room of visible) {
          if (!joinedRooms.current.has(room.id)) {
            socket.emit(WsEvents.RoomJoin, room.id);
            joinedRooms.current.add(room.id);
            console.log('[useChats] room:join', room.id);
          }
        }
      }
    } catch (e: any) {
      console.log('[useChats] load error:', e.message);
      setError(e.message ?? 'Не удалось загрузить чаты');
      setChats([]);
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    let detach: (() => void) | null = null;

    const tryAttach = () => {
      if (detach) return;
      const socket = getSocket();
      if (!socket) {
        console.log('[useChats] socket not ready yet, waiting…');
        return;
      }

      console.log('[useChats] attached to socket');

      const handler = (m: Message) => {
        console.log('[useChats] message:new →', m.roomId, m.text.slice(0, 30));
        // Убеждаемся, что мы в комнате, если нет — заходим
        if (!joinedRooms.current.has(m.roomId)) {
          socket.emit(WsEvents.RoomJoin, m.roomId);
          joinedRooms.current.add(m.roomId);
        }
        load(true);
      };

      socket.on(WsEvents.MessageNew, handler);

      detach = () => {
        console.log('[useChats] detached from socket');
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
  }, [load]);

  return { chats, loading, error, reload: load };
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

    // Ссылки на конкретные обработчики — чтобы отписаться только от них
    let handleNew: ((m: Message) => void) | null = null;
    let handleError: ((err: WsError) => void) | null = null;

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

        socket.on(WsEvents.MessageNew, handleNew);
        socket.on(WsEvents.Error, handleError);
      } catch (e: any) {
        if (mounted) setError(e.message ?? 'Не удалось открыть чат');
      } finally {
        if (mounted) setLoading(false);
      }
    })();

    return () => {
      mounted = false;
      const socket = socketRef.current;
      if (socket) {
        if (handleNew) socket.off(WsEvents.MessageNew, handleNew);
        if (handleError) socket.off(WsEvents.Error, handleError);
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