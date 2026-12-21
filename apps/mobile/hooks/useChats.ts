import { useCallback, useEffect, useRef, useState } from 'react';
import { apiRequest } from '../lib/api';
import { getSocket } from '../lib/socket';
import { onSocketReady } from '../lib/socket';
import { getToken, getUser } from '../lib/auth-storage';
import { errorMessage } from '../lib/error-message';
import { formatPreviewTime, formatTime, toInitials } from '../lib/format';
import { setActiveChat, getActiveChat } from '../lib/active-chat';
import {
  Limits,
  messagePreviewText,
  prependMessages,
  roomDisplayName,
  roomPreviewText,
  WsEvents,
  type Attachment,
  type Message,
  type MessageDeletedPayload,
  type MessagePage,
  type MessageReaction,
  type MessageStatusPayload,
  type Room,
  type RoomDeletedPayload,
  type SendMessagePayload,
  type TypingPayload,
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
  /** Сколько чужих сообщений ещё не прочитано. */
  unreadCount: number;
  /** Относительный URL аватара собеседника (для личек). */
  avatarUrl?: string | null;
  pinned?: boolean;
  muted?: boolean;
}

export interface ChatMessage {
  id: string;
  text: string;
  time: string;
  outgoing: boolean;
  authorUsername: string;
  date?: string;
  /** Цитата ответа (снимок) или null, если это не ответ. */
  replyTo: {
    id: string;
    authorUsername: string;
    text: string;
    attachmentKind?: string | null;
    attachmentMime?: string | null;
    attachmentName?: string | null;
    stickerId?: string | null;
  } | null;
  /** true, если сообщение меняли — показываем пометку. */
  edited: boolean;
  /** Оптимистично показано, ждём подтверждения сервером. */
  pending?: boolean;
  /** Отправка не удалась — можно повторить тапом. */
  failed?: boolean;
  /** id стикера из реестра `STICKERS` или null, если это не стикер. */
  stickerId?: string | null;
  /** Вложение: фото, видео, аудио, файл или голосовое сообщение. */
  attachment?: Attachment | null;
  reactions?: MessageReaction[];
  forwardedFrom?: { id: string; authorUsername: string } | null;
  deliveredAt?: string | null;
  readAt?: string | null;
  createdAt?: string;
}

export interface ChatMessagesState {
  messages: ChatMessage[];
  /** id текущего пользователя — нужен, чтобы подсветить свои реакции. */
  myId: string;
  chat: Room | null;
  loading: boolean;
  loadingOlder: boolean;
  hasMore: boolean;
  error: string | null;
  deleted: boolean;
  typingUsers: string[];
  sendMessage: (
    text: string,
    replyTo?: ChatMessage | null,
    attachment?: Attachment | null,
    stickerId?: string | null,
  ) => void;
  retryMessage: (id: string) => void;
  loadOlder: () => Promise<void>;
  editMessage: (id: string, text: string) => Promise<void>;
  /** scope: 'all' — у всех, 'me' — скрыть только у себя. */
  deleteMessage: (id: string, scope?: 'all' | 'me') => Promise<void>;
  toggleReaction: (id: string, emoji: string) => Promise<void>;
  forwardMessage: (id: string, toRoomId: string, caption?: string) => Promise<void>;
  emitTyping: (isTyping: boolean) => void;
  reload: () => void;
}

export interface ChatState {
  chats: ChatPreview[];
  rooms: Room[];
  activeRoom: Room | null;
  loading: boolean;
  error: string | null;
  setActiveRoom: (room: Room | null) => void;
  reload: (silent?: boolean, highlightRoomId?: string) => Promise<void>;
  /** Отметить чат прочитанным: локально обнуляем счётчик и уведомляем сервер. */
  markRead: (roomId: string) => void;
}

function roomToPreview(room: Room, justUpdated = false): ChatPreview {
  const isPrivate = room.type === 'private';

  const name = roomDisplayName(room);

  const preview = roomPreviewText(room);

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
    avatarUrl: room.peer?.avatarUrl ?? null,
    pinned: !!room.pinned,
    muted: !!room.muted,
    // Открытый чат читается по определению: счётчик для него всегда 0, даже
    // если ответ сервера ещё не успел обновиться после отметки о прочтении.
    unreadCount: room.id === getActiveChat() ? 0 : room.unreadCount,
  };
}

function toChatMessage(m: Message, myUserId: string): ChatMessage {
  return {
    id: m.id,
    text: m.text,
    time: formatTime(m.createdAt),
    outgoing: m.authorId === myUserId,
    authorUsername: m.authorUsername,
    replyTo: m.replyTo
      ? {
          id: m.replyTo.id,
          authorUsername: m.replyTo.authorUsername,
          text: m.replyTo.text,
          attachmentKind: m.replyTo.attachmentKind ?? null,
          attachmentMime: m.replyTo.attachmentMime ?? null,
          attachmentName: m.replyTo.attachmentName ?? null,
          stickerId: m.replyTo.stickerId ?? null,
        }
      : null,
    edited: m.editedAt !== null,
    stickerId: m.stickerId ?? null,
    attachment: m.attachment ?? null,
    reactions: m.reactions ?? [],
    forwardedFrom: m.forwardedFrom ?? null,
    deliveredAt: m.deliveredAt ?? null,
    readAt: m.readAt ?? null,
    createdAt: m.createdAt,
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
  const highlightTimers = useRef<Map<string, ReturnType<typeof setTimeout>>>(
    new Map(),
  );

  /** Фоновая отметка прочтения на сервере: сеть может отвалиться — молчим. */
  const postRead = useCallback((roomId: string) => {
    void (async () => {
      const token = await getToken();
      if (!token) return;
      await apiRequest<void>(`/rooms/${roomId}/read`, {
        method: 'POST',
        token,
      }).catch(() => {
        // Локально уже обнулено, повторим при следующем открытии.
      });
    })();
  }, []);

  /** Обнуляет счётчик комнаты в списке и уведомляет сервер. */
  const markRead = useCallback(
    (roomId: string) => {
      setRooms((prev) =>
        prev.map((r) => (r.id === roomId ? { ...r, unreadCount: 0 } : r)),
      );
      setChats((prev) =>
        prev.map((c) => (c.id === roomId ? { ...c, unreadCount: 0 } : c)),
      );
      postRead(roomId);
    },
    [postRead],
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

        // Сообщение в открытом чате — сразу отмечаем прочитанным, чтобы
        // счётчик не «мигнул» после фоновой перезагрузки списка.
        if (m.roomId === getActiveChat()) markRead(m.roomId);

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

      const handleDeleted = (payload: RoomDeletedPayload) => {
        // Чат удалён (собеседником или нами) — убираем его из списка сразу,
        // не дожидаясь перезагрузки /rooms.
        joinedRooms.current.delete(payload.roomId);
        setRooms((prev) => prev.filter((r) => r.id !== payload.roomId));
        setChats((prev) => prev.filter((c) => c.id !== payload.roomId));
      };

      // Меня добавили в группу или переименовали чат: перечитываем список,
      // чтобы чат появился и мы вошли в его сокет-комнату.
      const handleUpdated = () => {
        load(true);
      };

      socket.on(WsEvents.MessageNew, handler);
      socket.on(WsEvents.RoomDeleted, handleDeleted);
      socket.on(WsEvents.RoomUpdated, handleUpdated);

      detach = () => {
        socket.off(WsEvents.MessageNew, handler);
        socket.off(WsEvents.RoomDeleted, handleDeleted);
        socket.off(WsEvents.RoomUpdated, handleUpdated);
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
  }, [load, markRead]);

  return {
    chats,
    rooms,
    activeRoom,
    loading,
    error,
    setActiveRoom,
    reload: load,
    markRead,
  };
}

// --- Открытый чат: история + сокет ---

interface PendingEntry {
  text: string;
  /** id сообщения-родителя, если это ответ. */
  replyToId?: string;
  /** id уже загруженного вложения. */
  attachmentId?: string;
  /** id стикера из реестра. */
  stickerId?: string;
  /** Уже ушло в сокет — не повторяем при реконнекте, чтобы не задвоить. */
  emitted: boolean;
}

let tempCounter = 0;

export function useChatMessages(chatId: string): ChatMessagesState {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [myId, setMyId] = useState('');
  const [chat, setChat] = useState<Room | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deleted, setDeleted] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [typingUsers, setTypingUsers] = useState<string[]>([]);

  const socketRef = useRef<ReturnType<typeof getSocket>>(null);
  const lastTypingSentRef = useRef(0);
  const messagesRef = useRef<ChatMessage[]>([]);
  const myIdRef = useRef('');
  const myNameRef = useRef('');
  const pendingRef = useRef<Map<string, PendingEntry>>(new Map());
  const reactionInFlightRef = useRef<Set<string>>(new Set());
  const oldestRef = useRef<string | null>(null);
  const hasMoreRef = useRef(false);
  const loadingOlderRef = useRef(false);

  const reload = useCallback(() => setReloadKey((k) => k + 1), []);

  /**
   * Обновляет список сообщений и его зеркало. Обработчикам сокета нужен
   * актуальный список, а из замыкания `messages` может быть устаревшим.
   */
  const applyMessages = useCallback(
    (updater: (prev: ChatMessage[]) => ChatMessage[]) => {
      setMessages((prev) => {
        const next = updater(prev);
        messagesRef.current = next;
        return next;
      });
    },
    [],
  );

  /** Досылает неотправленное, когда сокет подключён. */
  const flushPending = useCallback(() => {
    const socket = socketRef.current;
    if (!socket || !socket.connected) return;
    for (const entry of pendingRef.current.values()) {
      if (entry.emitted) continue;
      const payload: SendMessagePayload = {
        roomId: chatId,
        text: entry.text,
        replyToId: entry.replyToId,
        attachmentId: entry.attachmentId,
        stickerId: entry.stickerId,
      };
      socket.emit(WsEvents.MessageSend, payload);
      entry.emitted = true;
    }
  }, [chatId]);

  const sendMessage = useCallback(
    (
      text: string,
      replyTo?: ChatMessage | null,
      attachment?: Attachment | null,
      stickerId?: string | null,
    ) => {
      const trimmed = text.trim();
      const sticker = stickerId ?? null;
      if (!trimmed && !attachment && !sticker) return;
      tempCounter += 1;
      const tempId = `tmp-${Date.now()}-${tempCounter}`;
      const optimistic: ChatMessage = {
        id: tempId,
        text: trimmed,
        time: formatTime(new Date().toISOString()),
        outgoing: true,
        authorUsername: myNameRef.current,
        replyTo: replyTo
          ? {
              id: replyTo.id,
              authorUsername: replyTo.authorUsername,
              text: truncateReply(messagePreviewText(replyTo)),
              attachmentKind: replyTo.attachment?.kind ?? null,
              attachmentMime: replyTo.attachment?.mime ?? null,
              attachmentName: replyTo.attachment?.name ?? null,
              stickerId: replyTo.stickerId ?? null,
            }
          : null,
        edited: false,
        pending: true,
        stickerId: sticker,
        attachment: attachment ?? null,
        reactions: [],
        forwardedFrom: null,
        deliveredAt: null,
        readAt: null,
        createdAt: new Date().toISOString(),
      };
      pendingRef.current.set(tempId, {
        text: trimmed,
        replyToId: replyTo?.id,
        attachmentId: attachment?.id,
        stickerId: sticker ?? undefined,
        emitted: false,
      });
      applyMessages((prev) => [...prev, optimistic]);
      flushPending();
    },
    [applyMessages, flushPending],
  );

  /** Повторить отправку «зависшего» сообщения. */
  const retryMessage = useCallback(
    (id: string) => {
      const msg = messagesRef.current.find((m) => m.id === id);
      if (!msg) return;
      pendingRef.current.set(id, {
        text: msg.text,
        replyToId: msg.replyTo?.id,
        attachmentId: msg.attachment?.id,
        stickerId: msg.stickerId ?? undefined,
        emitted: false,
      });
      applyMessages((prev) =>
        prev.map((m) =>
          m.id === id ? { ...m, pending: true, failed: false } : m,
        ),
      );
      flushPending();
    },
    [applyMessages, flushPending],
  );

  /** Изменить текст своего сообщения. */
  const editMessage = useCallback(
    async (id: string, text: string) => {
      const trimmed = text.trim();
      if (!trimmed) return;
      const target = messagesRef.current.find((m) => m.id === id);
      if (!target) return;
      const prevText = target.text;
      const prevEdited = target.edited;
      applyMessages((prev) =>
        prev.map((m) => (m.id === id ? { ...m, text: trimmed, edited: true } : m)),
      );
      try {
        const updated = await apiRequest<Message>(
          `/rooms/${chatId}/messages/${id}`,
          {
            method: 'PATCH',
            body: { text: trimmed },
          },
        );
        // Берём текст и пометку «изменено» из ответа сервера, не задевая
        // остальные сообщения и их реакции.
        applyMessages((prev) =>
          prev.map((m) =>
            m.id === id
              ? { ...m, text: updated.text, edited: Boolean(updated.editedAt) }
              : m,
          ),
        );
      } catch (e: unknown) {
        // Откатываем только изменённое сообщение, не трогая остальные.
        applyMessages((prev) =>
          prev.map((m) =>
            m.id === id ? { ...m, text: prevText, edited: prevEdited } : m,
          ),
        );
        setError(errorMessage(e, 'Не удалось изменить сообщение'));
      }
    },
    [applyMessages, chatId],
  );

  /** Удалить сообщение: у всех (автор/владелец) или скрыть только у себя. */
  const deleteMessage = useCallback(
    async (id: string, scope: 'all' | 'me' = 'all') => {
      const index = messagesRef.current.findIndex((m) => m.id === id);
      const removed = index >= 0 ? messagesRef.current[index] : null;
      applyMessages((prev) => prev.filter((m) => m.id !== id));
      try {
        await apiRequest<void>(
          `/rooms/${chatId}/messages/${id}${scope === 'me' ? '?scope=me' : ''}`,
          { method: 'DELETE' },
        );
      } catch (e: unknown) {
        // Возвращаем только удалённое сообщение на его место.
        if (removed) {
          applyMessages((prev) => {
            if (prev.some((m) => m.id === id)) return prev;
            const next = [...prev];
            next.splice(Math.min(index, next.length), 0, removed);
            return next;
          });
        }
        setError(errorMessage(e, 'Не удалось удалить сообщение'));
      }
    },
    [applyMessages, chatId],
  );

  /** Подгрузить более старые сообщения (курсор `before`). */
  const loadOlder = useCallback(async () => {
    if (loadingOlderRef.current || !hasMoreRef.current) return;
    const before = oldestRef.current;
    if (!before) return;
    loadingOlderRef.current = true;
    setLoadingOlder(true);
    try {
      const token = await getToken();
      const page = await apiRequest<MessagePage>(
        `/rooms/${chatId}/messages?limit=${Limits.historyDefaultLimit}&before=${encodeURIComponent(before)}`,
        { token },
      );
      const older = page.messages.map((m) =>
        toChatMessage(m, myIdRef.current),
      );
      applyMessages((prev) => prependMessages(older, prev));
      hasMoreRef.current = page.hasMore;
      setHasMore(page.hasMore);
      if (page.messages.length > 0) {
        oldestRef.current = page.messages[0].createdAt;
      }
    } catch (e: unknown) {
      setError(errorMessage(e, 'Не удалось загрузить историю'));
    } finally {
      loadingOlderRef.current = false;
      setLoadingOlder(false);
    }
  }, [applyMessages, chatId]);

  useEffect(() => {
    let mounted = true;

    setActiveChat(chatId);
    setDeleted(false);
    setError(null);
    hasMoreRef.current = false;
    setHasMore(false);
    oldestRef.current = null;
    pendingRef.current.clear();
    reactionInFlightRef.current.clear();

    let detachSocket: (() => void) | null = null;
    let unsubscribe: (() => void) | null = null;

    const attach = (socket: NonNullable<ReturnType<typeof getSocket>>) => {
      socketRef.current = socket;
      socket.emit(WsEvents.RoomJoin, chatId);

      const handleNew = (m: Message) => {
        if (!mounted || m.roomId !== chatId) return;
        const mapped = toChatMessage(m, myIdRef.current);
        if (mapped.outgoing) {
          // Подтверждение нашего оптимистичного сообщения — заменяем по
          // совокупности полей: текст, вложение, стикер и ответ.
          const idx = messagesRef.current.findIndex(
            (x) =>
              x.pending &&
              x.text === m.text &&
              (x.attachment?.id ?? null) === (m.attachment?.id ?? null) &&
              (x.stickerId ?? null) === (m.stickerId ?? null) &&
              (x.replyTo?.id ?? null) === (m.replyTo?.id ?? null),
          );
          if (idx >= 0) {
            const pendingId = messagesRef.current[idx].id;
            pendingRef.current.delete(pendingId);
            // Заменяем по id: список мог измениться между поиском и applied.
            applyMessages((prev) =>
              prev.map((x) => (x.id === pendingId ? mapped : x)),
            );
            return;
          }
        }
        if (messagesRef.current.some((x) => x.id === m.id)) return;
        applyMessages((prev) => [...prev, mapped]);
      };

      const handleError = (err: WsError) => {
        if (!mounted) return;
        setError(err.message);
        // Помечаем самое раннее неподтверждённое — вероятнее всего, это про него.
        const idx = messagesRef.current.findIndex((x) => x.pending);
        if (idx >= 0) {
          pendingRef.current.delete(messagesRef.current[idx].id);
          applyMessages((prev) =>
            prev.map((x, i) =>
              i === idx ? { ...x, pending: false, failed: true } : x,
            ),
          );
        }
      };

      const handleDeleted = (payload: RoomDeletedPayload) => {
        if (!mounted || payload.roomId !== chatId) return;
        setDeleted(true);
      };

      const handleMessageDeleted = (payload: MessageDeletedPayload) => {
        if (!mounted || payload.roomId !== chatId) return;
        applyMessages((prev) => prev.filter((x) => x.id !== payload.messageId));
      };

      const handleUpdated = (m: Message) => {
        if (!mounted || m.roomId !== chatId) return;
        if (!messagesRef.current.some((x) => x.id === m.id)) return;
        applyMessages((prev) =>
          prev.map((x) => (x.id === m.id ? toChatMessage(m, myIdRef.current) : x)),
        );
      };

      socket.on(WsEvents.MessageNew, handleNew);
      socket.on(WsEvents.Error, handleError);
      socket.on(WsEvents.RoomDeleted, handleDeleted);
      const handleTyping = (p: TypingPayload) => {
        if (!mounted || p.roomId !== chatId || p.userId === myIdRef.current) return;
        setTypingUsers((prev) => {
          if (p.isTyping) return prev.includes(p.username) ? prev : [...prev, p.username];
          return prev.filter((n) => n !== p.username);
        });
        if (p.isTyping) setTimeout(() => setTypingUsers((prev) => prev.filter((n) => n !== p.username)), 3500);
      };
      const handleStatus = (p: MessageStatusPayload) => {
        if (!mounted || p.roomId !== chatId) return;
        const ids = new Set(p.messageIds);
        applyMessages((prev) => prev.map((m) => ids.has(m.id) ? { ...m, deliveredAt: p.deliveredAt ?? m.deliveredAt, readAt: p.readAt ?? m.readAt } : m));
      };

      socket.on(WsEvents.MessageUpdated, handleUpdated);
      socket.on(WsEvents.Typing, handleTyping);
      socket.on(WsEvents.MessageStatus, handleStatus);
      socket.on(WsEvents.MessageDeleted, handleMessageDeleted);

      // Досылаем то, что не успело уйти, и повторяем после реконнекта.
      flushPending();

      detachSocket = () => {
        socket.off(WsEvents.MessageNew, handleNew);
        socket.off(WsEvents.Error, handleError);
        socket.off(WsEvents.RoomDeleted, handleDeleted);
        socket.off(WsEvents.MessageUpdated, handleUpdated);
        socket.off(WsEvents.Typing, handleTyping);
        socket.off(WsEvents.MessageStatus, handleStatus);
        socket.off(WsEvents.MessageDeleted, handleMessageDeleted);
        detachSocket = null;
      };
    };

    (async () => {
      setLoading(true);
      setError(null);
      try {
        const token = await getToken();
        if (!token) throw new Error('Нужно войти');

        const me = await getUser<{ id: string; username: string }>();
        myIdRef.current = me?.id ?? '';
        setMyId(myIdRef.current);
        myNameRef.current = me?.username ?? '';

        const room = await apiRequest<Room>(`/rooms/${chatId}`, { token });
        if (!mounted) return;
        setChat(room);

        const page = await apiRequest<MessagePage>(
          `/rooms/${chatId}/messages?limit=${Limits.historyDefaultLimit}`,
          { token },
        );
        if (!mounted) return;
        applyMessages(() =>
          page.messages.map((m) => toChatMessage(m, myIdRef.current)),
        );
        hasMoreRef.current = page.hasMore;
        setHasMore(page.hasMore);
        oldestRef.current = page.messages[0]?.createdAt ?? null;

        // Подписка на (пере)подключение сокета: при реконнекте заново входим
        // в комнату и досылаем неотправленное. `onSocketReady` срабатывает и
        // на первый `connect`, поэтому свежий сокет тут же и подхватится.
        unsubscribe = onSocketReady(() => {
          const s = getSocket();
          if (!s || !mounted) return;
          if (!detachSocket) {
            attach(s);
            return;
          }
          s.emit(WsEvents.RoomJoin, chatId);
          flushPending();
        });

        const socket = getSocket();
        if (socket) attach(socket);
      } catch (e: unknown) {
        if (mounted) setError(errorMessage(e, 'Не удалось открыть чат'));
      } finally {
        if (mounted) setLoading(false);
      }
    })();

    return () => {
      mounted = false;
      setActiveChat(null);
      unsubscribe?.();
      detachSocket?.();
    };
  }, [chatId, reloadKey, applyMessages, flushPending]);

  const toggleReaction = useCallback(
    async (id: string, emoji: string) => {
      const msg = messagesRef.current.find((m) => m.id === id);
      if (!msg || msg.pending || msg.failed) return;
      const me = myIdRef.current;
      if (!me) return;
      const flightKey = `${id}:${emoji}`;
      if (reactionInFlightRef.current.has(flightKey)) return;

      const mine =
        msg.reactions?.find((r) => r.emoji === emoji)?.userIds.includes(me) ??
        false;
      reactionInFlightRef.current.add(flightKey);

      // Оптимистично переключаем только выбранную реакцию.
      applyMessages((prev) =>
        prev.map((m) =>
          m.id === id
            ? {
                ...m,
                reactions: toggleLocal(m.reactions ?? [], emoji, me, !mine),
              }
            : m,
        ),
      );

      try {
        const updated = await apiRequest<Message>(
          `/rooms/${chatId}/messages/${id}/reactions${
            mine ? `/${encodeURIComponent(emoji)}` : ''
          }`,
          mine ? { method: 'DELETE' } : { method: 'POST', body: { emoji } },
        );
        // Синхронизируем только тот эмодзи, который переключали: полный
        // набор из ответа мог бы затереть реакции, поставленные параллельно.
        applyMessages((prev) =>
          prev.map((m) =>
            m.id === id
              ? {
                  ...m,
                  reactions: syncReaction(
                    m.reactions ?? [],
                    emoji,
                    updated?.reactions ?? [],
                  ),
                }
              : m,
          ),
        );
      } catch (e: unknown) {
        // Откатываем только эту реакцию, не трогая остальные.
        applyMessages((prev) =>
          prev.map((m) =>
            m.id === id
              ? {
                  ...m,
                  reactions: toggleLocal(
                    m.reactions ?? [],
                    emoji,
                    me,
                    mine,
                  ),
                }
              : m,
          ),
        );
        setError(errorMessage(e, 'Не удалось поставить реакцию'));
      } finally {
        reactionInFlightRef.current.delete(flightKey);
      }
    },
    [applyMessages, chatId],
  );

  const forwardMessage = useCallback(
    async (id: string, toRoomId: string, caption?: string) => {
      await apiRequest<Message>(`/rooms/${chatId}/messages/${id}/forward`, {
        method: 'POST',
        body: {
          toRoomId,
          ...(caption && caption.trim() ? { caption: caption.trim() } : {}),
        },
      });
    },
    [chatId],
  );

  const emitTyping = useCallback((isTyping: boolean) => {
    const socket = socketRef.current;
    if (!socket || !socket.connected) return;
    const now = Date.now();
    if (isTyping && now - lastTypingSentRef.current < 1500) return;
    lastTypingSentRef.current = now;
    socket.emit(WsEvents.Typing, { roomId: chatId, isTyping });
  }, [chatId]);

  return {
    messages,
    myId,
    chat,
    loading,
    loadingOlder,
    hasMore,
    error,
    deleted,
    typingUsers,
    toggleReaction,
    forwardMessage,
    emitTyping,
    sendMessage,
    retryMessage,
    loadOlder,
    editMessage,
    deleteMessage,
    reload,
  };
}

/** Локально переключает реакцию: добавляет/убирает id пользователя в списке. */
function toggleLocal(
  reactions: MessageReaction[],
  emoji: string,
  userId: string,
  add: boolean,
): MessageReaction[] {
  const clone = reactions.map((r) => ({
    emoji: r.emoji,
    userIds: [...r.userIds],
  }));
  const target = clone.find((r) => r.emoji === emoji);
  if (add) {
    if (target) {
      if (!target.userIds.includes(userId)) target.userIds.push(userId);
    } else {
      clone.push({ emoji, userIds: [userId] });
    }
    return clone;
  }
  if (target) {
    target.userIds = target.userIds.filter((u) => u !== userId);
    if (target.userIds.length === 0) {
      clone.splice(clone.indexOf(target), 1);
    }
  }
  return clone;
}

/**
 * Берём из ответа сервера только тот эмодзи, который переключали.
 * Остальные реакции сохраняем как есть: их могли изменить параллельно.
 */
function syncReaction(
  reactions: MessageReaction[],
  emoji: string,
  server: MessageReaction[],
): MessageReaction[] {
  const incoming = server.find((r) => r.emoji === emoji);
  const rest = reactions.filter((r) => r.emoji !== emoji);
  if (!incoming || incoming.userIds.length === 0) return rest;
  return [...rest, { emoji, userIds: [...incoming.userIds] }];
}

/** Текст цитаты для оптимистичного превью: тот же предел, что и на сервере. */
function truncateReply(text: string): string {
  return text.length > Limits.replyPreviewMax
    ? `${text.slice(0, Limits.replyPreviewMax - 1)}…`
    : text;
}