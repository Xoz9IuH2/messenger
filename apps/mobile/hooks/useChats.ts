import { useEffect, useRef, useState } from 'react';
import { getSocket, connectSocket } from '../lib/socket';
import { getToken, getUser } from '../lib/auth-storage';
import {
  WsEvents,
  type Message,
  type SendMessagePayload,
} from '../lib/ws-events';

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
  date?: string;
}

const MOCK_CHATS: ChatPreview[] = [
  {
    id: '1',
    initials: 'АС',
    name: 'Анна Соколова',
    preview: 'Скинула файлы, посмотри пожалуйста',
    time: '14:32',
    unread: 3,
    online: true,
  },
  {
    id: '2',
    initials: 'КП',
    name: 'Команда · Продукт',
    preview: 'Максим: релиз переносим на пятницу',
    time: '13:07',
    unread: 12,
    isGroup: true,
  },
  {
    id: '3',
    initials: 'ДО',
    name: 'Дмитрий Орлов',
    preview: 'Перевёл 0.5 ETH, проверь кошелёк',
    time: '11:48',
    online: true,
  },
  {
    id: '4',
    initials: 'Л',
    name: 'Лена',
    preview: 'Ты сегодня свободен вечером?',
    time: '09:21',
  },
  {
    id: '5',
    initials: 'CS',
    name: 'Crypto Signals',
    preview: 'BTC пробил уровень сопротивления',
    time: 'Вчера',
    muted: true,
    isGroup: true,
  },
  {
    id: '6',
    initials: 'М',
    name: 'Мама',
    preview: 'Позвони как освободишься',
    time: 'Вчера',
    unread: 1,
  },
  {
    id: '7',
    initials: 'П',
    name: 'Поддержка',
    preview: 'Ваше обращение закрыто',
    time: 'Пн',
  },
];

export function useChats() {
  const [chats, setChats] = useState<ChatPreview[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const t = setTimeout(() => {
      setChats(MOCK_CHATS);
      setLoading(false);
    }, 200);
    return () => clearTimeout(t);
  }, []);

  const unreadCount = chats.filter((c) => c.unread).length;

  return { chats, loading, unreadCount };
}

function toChatMessage(m: Message, myUserId: string): ChatMessage {
  const d = new Date(m.createdAt);
  return {
    id: m.id,
    text: m.text,
    time: `${d.getHours().toString().padStart(2, '0')}:${d
      .getMinutes()
      .toString()
      .padStart(2, '0')}`,
    outgoing: m.authorId === myUserId,
  };
}

export function useChatMessages(chatId: string) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const socketRef = useRef<ReturnType<typeof getSocket>>(null);

  useEffect(() => {
    let mounted = true;

    (async () => {
      const token = await getToken();
      if (!token) {
        setLoading(false);
        return;
      }

      const me = await getUser<{ id: string }>();
      const myId = me?.id ?? '';

      const socket = connectSocket(token);
      socketRef.current = socket;

      socket.emit(WsEvents.RoomJoin, chatId);

      socket.on(WsEvents.MessageNew, (m: Message) => {
        if (!mounted || m.roomId !== chatId) return;
        setMessages((prev) => [...prev, toChatMessage(m, myId)]);
      });

      setLoading(false);
    })();

    return () => {
      mounted = false;
      if (socketRef.current) {
        socketRef.current.off(WsEvents.MessageNew);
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

  const chat = MOCK_CHATS.find((c) => c.id === chatId);

  return { messages, chat, loading, sendMessage };
}