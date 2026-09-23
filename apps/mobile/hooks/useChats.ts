import { useEffect, useState } from 'react';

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
  outgoing: boolean; // true = наше сообщение, false = собеседника
  date?: string;     // "Сегодня", "Вчера" — разделитель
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

const MOCK_MESSAGES: Record<string, ChatMessage[]> = {
  '1': [
    { id: 'm1', text: 'Привет! Как дела с макетами?', time: '14:02', outgoing: false, date: 'Сегодня' },
    { id: 'm2', text: 'Привет! Почти закончил, осталась пара экранов', time: '14:05', outgoing: true },
    { id: 'm3', text: 'Супер. Успеем к завтрашнему созвону?', time: '14:06', outgoing: false },
    { id: 'm4', text: 'Да, к утру всё будет готово', time: '14:20', outgoing: true },
    { id: 'm5', text: 'Скинула файлы, посмотри пожалуйста', time: '14:32', outgoing: false },
  ],
};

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

export function useChatMessages(chatId: string) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // TODO: подключить socket.io — слушать событие message:new
    const t = setTimeout(() => {
      setMessages(MOCK_MESSAGES[chatId] ?? []);
      setLoading(false);
    }, 200);
    return () => clearTimeout(t);
  }, [chatId]);

  const sendMessage = (text: string) => {
    // TODO: заменить на socket.emit('message:send', { roomId, text })
    const now = new Date();
    const time = `${now.getHours().toString().padStart(2, '0')}:${now
      .getMinutes()
      .toString()
      .padStart(2, '0')}`;
    setMessages((prev) => [
      ...prev,
      { id: `local-${Date.now()}`, text, time, outgoing: true },
    ]);
  };

  const chat = MOCK_CHATS.find((c) => c.id === chatId);

  return { messages, chat, loading, sendMessage };
}