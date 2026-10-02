import { useCallback, useEffect, useRef, useState } from 'react';
import { apiRequest } from '../lib/api';
import { getSocket, connectSocket } from '../lib/socket';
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
  unread?: number;
  online?: boolean;
  muted?: boolean;
  avatarColor?: string;
  isGroup?: boolean;
}

export interface ChatMessage {
  id: string;
  text: string;
  time: string;
  outgoing: boolean;
  authorUsername: string;
  date?: string;
}

/** Room (сервер) → ChatPreview (UI). */
function roomToPreview(room: Room): ChatPreview {
  const isPrivate = room.type === 'private';
  const name = room.name ?? (isPrivate ? 'Личка' : 'Чат');
  const initials = name
    .split(' ')
    .map((w) => w[0])
    .filter(Boolean)
    .slice(0, 2)
    .join('')
    .toUpperCase();

  return {
    id: room.id,
    initials: initials || '?',
    name,
    preview: '', // ждём lastMessage
    time: '',
    isGroup: !isPrivate,
  };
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

// --- Список чатов ---

export function useChats() {
  const [chats, setChats] = useState<ChatPreview[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const token = await getToken();
      if (!token) {
        setChats([]);
        setError('Нужно войти');
        return;
      }
      const rooms = await apiRequest<Room[]>('/rooms', { token });
      setChats(rooms.map(roomToPreview));
    } catch (e: any) {
      setError(e.message ?? 'Не удалось загрузить чаты');
      setChats([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const unreadCount = chats.filter((c) => c.unread).length;

  return { chats, loading, error, unreadCount, reload: load };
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

    (async () => {
      setLoading(true);
      setError(null);
      try {
        const token = await getToken();
        if (!token) throw new Error('Нужно войти');

        const me = await getUser<{ id: string }>();
        const myId = me?.id ?? '';

        // 1. Метаданные комнаты (403, если не участник)
        const room = await apiRequest<Room>(`/rooms/${chatId}`, { token });
        if (!mounted) return;
        setChat(room);

        // 2. История с сервера — источник правды
        const page = await apiRequest<MessagePage>(
          `/rooms/${chatId}/messages?limit=50`,
          { token },
        );
        if (!mounted) return;
        setMessages(page.messages.map((m) => toChatMessage(m, myId)));

        // 3. Сокет для новых сообщений
        const socket = connectSocket(token);
        socketRef.current = socket;
        socket.emit(WsEvents.RoomJoin, chatId);

        socket.on(WsEvents.MessageNew, (m: Message) => {
          if (!mounted || m.roomId !== chatId) return;
          setMessages((prev) => [...prev, toChatMessage(m, myId)]);
        });

        socket.on(WsEvents.Error, (err: WsError) => {
          if (!mounted) return;
          setError(err.message);
        });
      } catch (e: any) {
        if (mounted) setError(e.message ?? 'Не удалось открыть чат');
      } finally {
        if (mounted) setLoading(false);
      }
    })();

    return () => {
      mounted = false;
      if (socketRef.current) {
        socketRef.current.off(WsEvents.MessageNew);
        socketRef.current.off(WsEvents.Error);
        socketRef.current.emit(WsEvents.RoomLeave, chatId);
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