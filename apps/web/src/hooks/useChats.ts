import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  Attachment,
  Message,
  MessageDeletedPayload,
  MessagePage,
  MessageReaction,
  MessageStatusPayload,
  Room,
  RoomDeletedPayload,
  WsError,
} from '@messenger/shared';
import {
  Limits,
  WsEvents,
  messagePreviewText,
  prependMessages,
  sortRoomsByActivity,
} from '@messenger/shared';
import { apiRequest } from '../lib/api';
import { getSocket, onSocketReady } from '../lib/socket';
import { getUser as getStoredUser } from '../lib/session';

export interface ChatState {
  rooms: Room[];
  activeRoom: Room | null;
  loading: boolean;
  error: string | null;
  /** Если чат открыт из поиска — id сообщения, к которому нужно прокрутить. */
  focusMessageId: string | null;
  setActiveRoom: (room: Room | null, messageId?: string | null) => void;
  clearFocusMessage: () => void;
  reload: (preferredId?: string) => Promise<Room | null>;
}

export function useChats(): ChatState {
  const [rooms, setRooms] = useState<Room[]>([]);
  const [activeRoom, setActiveRoom] = useState<Room | null>(null);
  const [focusMessageId, setFocusMessageId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const activeRoomIdRef = useRef<string | null>(null);
  const joinedRooms = useRef<Set<string>>(new Set());
  const myIdRef = useRef(getStoredUser()?.id ?? '');

  /**
   * Отмечает чат прочитанным на сервере. Счётчик в UI обнуляется сразу, а
   * запрос уходит в фоне: потеря сети не должна ломать открытие чата.
   */
  const postRead = useCallback((roomId: string) => {
    void apiRequest<void>(`/rooms/${roomId}/read`, { method: 'POST' }).catch(
      () => {
        // Молча: локально уже обнулено, повтор произойдёт при следующем открытии.
      },
    );
  }, []);

  /** Обнуляет счётчик комнаты и уведомляет сервер. */
  const markRead = useCallback(
    (roomId: string) => {
      setRooms((prev) =>
        prev.map((room) =>
          room.id === roomId && room.unreadCount > 0
            ? { ...room, unreadCount: 0 }
            : room,
        ),
      );
      postRead(roomId);
    },
    [postRead],
  );

  const load = useCallback(async (preferredId?: string) => {
    try {
      const list = await apiRequest<Room[]>('/rooms/');
      setRooms(list);
      const next =
        list.find((r) => r.id === preferredId) ??
        list.find((r) => r.id === activeRoomIdRef.current) ??
        null;
      setActiveRoom(next);
      // Открытый чат считается прочитанным: серверный счётчик обнуляем.
      if (next) markRead(next.id);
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
  }, [markRead]);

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
        const mine = msg.authorId === myIdRef.current;
        const isActive = activeRoomIdRef.current === msg.roomId;
        setRooms((prev) =>
          sortRoomsByActivity(
            prev.map((room) =>
              room.id === msg.roomId
                ? {
                    ...room,
                    lastMessage: {
                      id: msg.id,
                      text: msg.text,
                      createdAt: msg.createdAt,
                      authorUsername: msg.authorUsername,
                      stickerId: msg.stickerId ?? null,
                      attachmentKind: msg.attachment?.kind ?? null,
                      attachmentMime: msg.attachment?.mime ?? null,
                      attachmentName: msg.attachment?.name ?? null,
                    },
                    // Своё сообщение и открытый чат счётчик не крутят.
                    unreadCount:
                      mine || isActive ? room.unreadCount : room.unreadCount + 1,
                  }
                : room,
            ),
          ),
        );
        // Пришло в открытый чат — держим серверную отметку актуальной.
        if (isActive && !mine) postRead(msg.roomId);
      };

      const onErr = (err: WsError) => setError(err.message);

      const onDeleted = (payload: RoomDeletedPayload) => {
        // Чат удалён — убираем из списка, а открытый закрываем.
        setRooms((prev) => prev.filter((room) => room.id !== payload.roomId));
        setActiveRoom((prev) => (prev?.id === payload.roomId ? null : prev));
      };

      // Состав/название чата изменились (меня добавили в группу, переименовали)
      // — перечитываем список, чтобы чат появился и я вошёл в сокет-комнату.
      const onUpdated = () => {
        void load();
      };

      socket.on(WsEvents.MessageNew, handler);
      socket.on(WsEvents.Error, onErr);
      socket.on(WsEvents.RoomDeleted, onDeleted);
      socket.on(WsEvents.RoomUpdated, onUpdated);

      detach = () => {
        socket.off(WsEvents.MessageNew, handler);
        socket.off(WsEvents.Error, onErr);
        socket.off(WsEvents.RoomDeleted, onDeleted);
        socket.off(WsEvents.RoomUpdated, onUpdated);
        detach = null;
      };
    };

    tryAttach();
    const unsub = onSocketReady(tryAttach);

    return () => {
      unsub();
      detach?.();
    };
  }, [postRead, load]);

  useEffect(() => {
    activeRoomIdRef.current = activeRoom?.id ?? null;
    const socket = getSocket();
    if (socket?.connected && activeRoom) {
      socket.emit(WsEvents.RoomJoin, activeRoom.id);
    }
  }, [activeRoom]);

  /**
   * Выбор чата: сразу обнуляем его счётчик и отмечаем прочитанным на сервере.
   * Второй аргумент — id сообщения для перехода (из результатов поиска).
   */
  const selectRoom = useCallback(
    (room: Room | null, messageId: string | null = null) => {
      setActiveRoom(room);
      setFocusMessageId(room ? messageId : null);
      if (room) markRead(room.id);
    },
    [markRead],
  );

  const clearFocusMessage = useCallback(() => setFocusMessageId(null), []);

  return {
    rooms,
    activeRoom,
    loading,
    error,
    focusMessageId,
    setActiveRoom: selectRoom,
    clearFocusMessage,
    reload: load,
  };
}

export interface UseChatMessages {
  messages: UiMessage[];
  loading: boolean;
  loadingOlder: boolean;
  hasMore: boolean;
  error: string | null;
  send: (
    text: string,
    replyTo?: Message | null,
    attachment?: Attachment | null,
    stickerId?: string | null,
  ) => void;
  retry: (id: string) => void;
  loadOlder: () => Promise<void>;
  edit: (id: string, text: string) => Promise<void>;
  /** scope: 'all' — у всех, 'me' — скрыть только у себя. */
  remove: (id: string, scope?: 'all' | 'me') => Promise<void>;
  toggleReaction: (id: string, emoji: string) => Promise<void>;
  forward: (id: string, toRoomId: string, caption?: string) => Promise<void>;
  reload: () => void;
}

/** Сообщение в интерфейсе: к серверному Message добавляем статус отправки. */
export type UiMessage = Message & {
  /** Показано оптимистично, ждём подтверждения сервером. */
  pending?: boolean;
  /** Отправка не удалась — тап повторяет. */
  failed?: boolean;
};

interface PendingEntry {
  text: string;
  /** id сообщения-родителя, если это ответ (необязательно). */
  replyToId?: string;
  /** id вложения, приложенного к сообщению (необязательно). */
  attachmentId?: string;
  /** id стикера (необязательно). */
  stickerId?: string;
  /** Уже ушло в сокет — не повторяем при реконнекте, чтобы не задвоить. */
  emitted: boolean;
}

let tempCounter = 0;

export function useChatMessages(roomId: string | null): UseChatMessages {
  const [messages, setMessages] = useState<UiMessage[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const socketRef = useRef<ReturnType<typeof getSocket>>(null);
  const messagesRef = useRef<UiMessage[]>([]);
  const myIdRef = useRef('');
  const myNameRef = useRef('');
  const pendingRef = useRef<Map<string, PendingEntry>>(new Map());
  const reactionInFlightRef = useRef<Set<string>>(new Set());
  const oldestRef = useRef<string | null>(null);
  const hasMoreRef = useRef(false);
  const loadingOlderRef = useRef(false);

  const reload = useCallback(() => setReloadKey((k) => k + 1), []);

  const applyMessages = useCallback(
    (updater: (prev: UiMessage[]) => UiMessage[]) => {
      setMessages((prev) => {
        const next = updater(prev);
        messagesRef.current = next;
        return next;
      });
    },
    [],
  );

  const flushPending = useCallback(() => {
    const socket = socketRef.current;
    if (!socket || !socket.connected || !roomId) return;
    for (const entry of pendingRef.current.values()) {
      if (entry.emitted) continue;
      socket.emit(WsEvents.MessageSend, {
        roomId,
        text: entry.text,
        replyToId: entry.replyToId,
        attachmentId: entry.attachmentId,
        stickerId: entry.stickerId,
      });
      entry.emitted = true;
    }
  }, [roomId]);

  useEffect(() => {
    if (!roomId) {
      setMessages([]);
      messagesRef.current = [];
      setLoading(false);
      return;
    }

    let mounted = true;
    let attached = false;
    let handleNew: ((m: Message) => void) | null = null;
    let handleError: ((err: WsError) => void) | null = null;
    let handleUpdated: ((m: Message) => void) | null = null;
    let detachSocket: (() => void) | null = null;

    hasMoreRef.current = false;
    setHasMore(false);
    oldestRef.current = null;
    pendingRef.current.clear();
    reactionInFlightRef.current.clear();

    const attach = () => {
      const socket = getSocket();
      if (!socket || attached) return false;
      attached = true;

      socketRef.current = socket;
      socket.emit(WsEvents.RoomJoin, roomId);

      handleNew = (m: Message) => {
        if (!mounted || m.roomId !== roomId) return;
        const outgoing = m.authorId === myIdRef.current;
        if (outgoing) {
          // Ищем своё оптимистичное сообщение по всем признакам: одинаковый
          // текст у двух сообщений (или два стикера подряд) не должен
          // приводить к замене не того пузыря.
          let pendingId: string | null = null;
          for (const [tempId, entry] of pendingRef.current) {
            const sameMessage =
              entry.text === m.text &&
              (entry.attachmentId ?? null) === (m.attachment?.id ?? null) &&
              (entry.stickerId ?? null) === (m.stickerId ?? null) &&
              (entry.replyToId ?? null) === (m.replyTo?.id ?? null);
            if (sameMessage) {
              pendingId = tempId;
              break;
            }
          }
          if (pendingId) {
            pendingRef.current.delete(pendingId);
            applyMessages((prev) =>
              prev.map((x) => (x.id === pendingId ? m : x)),
            );
            return;
          }
        }
        if (messagesRef.current.some((x) => x.id === m.id)) return;
        applyMessages((prev) => [...prev.slice(-499), m]);
      };

      handleError = (err: WsError) => {
        if (!mounted) return;
        setError(err.message);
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

      handleUpdated = (m: Message) => {
        if (!mounted || m.roomId !== roomId) return;
        if (!messagesRef.current.some((x) => x.id === m.id)) return;
        applyMessages((prev) => prev.map((x) => (x.id === m.id ? m : x)));
      };

      const handleStatus = (p: MessageStatusPayload) => {
        if (!mounted || p.roomId !== roomId) return;
        const ids = new Set(p.messageIds);
        applyMessages((prev) =>
          prev.map((x) => ids.has(x.id) ? { ...x, deliveredAt: p.deliveredAt ?? x.deliveredAt ?? null, readAt: p.readAt ?? x.readAt ?? null } : x),
        );
      };

      const handleDeleted = (p: MessageDeletedPayload) => {
        if (!mounted || p.roomId !== roomId) return;
        applyMessages((prev) => prev.filter((x) => x.id !== p.messageId));
      };

      socket.on(WsEvents.MessageNew, handleNew);
      socket.on(WsEvents.Error, handleError);
      socket.on(WsEvents.MessageUpdated, handleUpdated);
      socket.on(WsEvents.MessageStatus, handleStatus);
      socket.on(WsEvents.MessageDeleted, handleDeleted);

      flushPending();

      detachSocket = () => {
        const s = socketRef.current;
        if (s && handleNew) s.off(WsEvents.MessageNew, handleNew);
        if (s && handleError) s.off(WsEvents.Error, handleError);
        if (s && handleUpdated) s.off(WsEvents.MessageUpdated, handleUpdated);
        if (s) s.off(WsEvents.MessageStatus, handleStatus);
        if (s) s.off(WsEvents.MessageDeleted, handleDeleted);
        detachSocket = null;
      };

      return true;
    };

    // На каждый (ре)коннект: заходим в комнату и досылаем неотправленное.
    const unsubReady = onSocketReady(() => {
      if (!mounted) return;
      const wasAttached = attach();
      const socket = socketRef.current;
      if (!wasAttached && socket) {
        socket.emit(WsEvents.RoomJoin, roomId);
        flushPending();
      }
    });

    (async () => {
      setLoading(true);
      setError(null);
      try {
        const me = getStoredUser();
        myIdRef.current = me?.id ?? '';
        myNameRef.current = me?.username ?? '';

        const page = await apiRequest<MessagePage>(
          `/rooms/${roomId}/messages?limit=${Limits.historyDefaultLimit}`,
        );
        if (!mounted) return;
        applyMessages(() => page.messages);
        hasMoreRef.current = page.hasMore;
        setHasMore(page.hasMore);
        oldestRef.current = page.messages[0]?.createdAt ?? null;

        attach();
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
      unsubReady();
      if (detachSocket) detachSocket();
    };
  }, [roomId, reloadKey, applyMessages, flushPending]);

  const send = useCallback(
    (
      text: string,
      replyTo?: Message | null,
      attachment?: Attachment | null,
      stickerId?: string | null,
    ) => {
      if (!roomId) return;
      const trimmed = text.trim();
      const sticker = stickerId ?? null;
      if (!trimmed && !attachment && !sticker) return;
      tempCounter += 1;
      const tempId = `tmp-${Date.now()}-${tempCounter}`;
      const optimistic: UiMessage = {
        id: tempId,
        roomId,
        authorId: myIdRef.current,
        authorUsername: myNameRef.current,
        text: trimmed,
        createdAt: new Date().toISOString(),
        editedAt: null,
        replyTo: replyTo
          ? {
              id: replyTo.id,
              authorUsername: replyTo.authorUsername,
              text: truncateReply(messagePreviewText(replyTo)),
            }
          : null,
        reactions: [],
        attachment: attachment ?? null,
        stickerId: sticker,
        forwardedFrom: null,
        deliveredAt: null,
        readAt: null,
        pending: true,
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
    [applyMessages, flushPending, roomId],
  );

  const retry = useCallback(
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

  const edit = useCallback(
    async (id: string, text: string) => {
      if (!roomId) return;
      const trimmed = text.trim();
      if (!trimmed) return;
      const target = messagesRef.current.find((m) => m.id === id);
      if (!target) return;
      const prevText = target.text;
      const prevEditedAt = target.editedAt;
      applyMessages((prev) =>
        prev.map((m) =>
          m.id === id ? { ...m, text: trimmed, editedAt: new Date().toISOString() } : m,
        ),
      );
      try {
        const updated = await apiRequest<Message>(`/rooms/${roomId}/messages/${id}`, {
          method: 'PATCH',
          body: JSON.stringify({ text: trimmed }),
        });
        // Применяем ответ только к этому сообщению — остальные (включая
        // параллельные реакции и новые сообщения) не откатываются.
        applyMessages((prev) =>
          prev.map((m) =>
            m.id === id ? { ...m, text: updated.text, editedAt: updated.editedAt } : m,
          ),
        );
      } catch (err) {
        applyMessages((prev) =>
          prev.map((m) =>
            m.id === id ? { ...m, text: prevText, editedAt: prevEditedAt } : m,
          ),
        );
        setError(
          err instanceof Error ? err.message : 'Не удалось изменить сообщение',
        );
      }
    },
    [applyMessages, roomId],
  );

  const remove = useCallback(
    async (id: string, scope: 'all' | 'me' = 'all') => {
      if (!roomId) return;
      const index = messagesRef.current.findIndex((m) => m.id === id);
      if (index < 0) return;
      const removed = messagesRef.current[index];
      applyMessages((prev) => prev.filter((m) => m.id !== id));
      try {
        await apiRequest<void>(
          `/rooms/${roomId}/messages/${id}${scope === 'me' ? '?scope=me' : ''}`,
          { method: 'DELETE' },
        );
      } catch (err) {
        // Возвращаем только удалённое сообщение на его место, не трогая
        // остальную ленту, которая могла измениться за время запроса.
        applyMessages((prev) => {
          if (prev.some((m) => m.id === id)) return prev;
          const next = [...prev];
          next.splice(Math.min(index, next.length), 0, removed);
          return next;
        });
        setError(
          err instanceof Error ? err.message : 'Не удалось удалить сообщение',
        );
      }
    },
    [applyMessages, roomId],
  );

  /**
   * Поставить/снять свою реакцию. Оптимистично обновляем только это сообщение
   * и только нужный эмодзи; при ошибке откатываем лишь свою реакцию, а при
   * успехе синхронизируем с сервером только этот эмодзи, не затирая остальные.
   * Повторный клик по тому же эмодзи в полёте игнорируется.
   */
  const toggleReaction = useCallback(
    async (id: string, emoji: string) => {
      if (!roomId) return;
      const msg = messagesRef.current.find((m) => m.id === id);
      if (!msg) return;
      const me = myIdRef.current;
      if (!me) return;
      const flightKey = `${id}:${emoji}`;
      if (reactionInFlightRef.current.has(flightKey)) return;

      const mine =
        msg.reactions.find((r) => r.emoji === emoji)?.userIds.includes(me) ??
        false;
      reactionInFlightRef.current.add(flightKey);

      applyMessages((prev) =>
        prev.map((m) =>
          m.id === id
            ? { ...m, reactions: toggleLocal(m.reactions, emoji, me, !mine) }
            : m,
        ),
      );

      try {
        const updated = await apiRequest<Message>(
          `/rooms/${roomId}/messages/${id}/reactions${
            mine ? `/${encodeURIComponent(emoji)}` : ''
          }`,
          mine
            ? { method: 'DELETE' }
            : { method: 'POST', body: JSON.stringify({ emoji }) },
        );
        // Применяем только переключаемый эмодзи: ответ сервера может не
        // содержать реакции, которые поставили параллельно в других клиентах.
        applyMessages((prev) =>
          prev.map((m) =>
            m.id === id
              ? { ...m, reactions: syncReaction(m.reactions, emoji, updated.reactions) }
              : m,
          ),
        );
      } catch (err) {
        // Откат идемпотентен: снимаем/возвращаем только мой голос за этот
        // эмодзи и не затираем реакции других людей и других сообщений.
        applyMessages((prev) =>
          prev.map((m) =>
            m.id === id
              ? { ...m, reactions: toggleLocal(m.reactions, emoji, me, mine) }
              : m,
          ),
        );
        setError(
          err instanceof Error ? err.message : 'Не удалось поставить реакцию',
        );
      } finally {
        reactionInFlightRef.current.delete(flightKey);
      }
    },
    [applyMessages, roomId],
  );

  /** Переслать сообщение в другой чат. Появляется там по событию message:new. */
  const forward = useCallback(
    async (id: string, toRoomId: string, caption?: string) => {
      if (!roomId) return;
      try {
        await apiRequest<Message>(`/rooms/${roomId}/messages/${id}/forward`, {
          method: 'POST',
          body: JSON.stringify({
            toRoomId,
            ...(caption && caption.trim() ? { caption: caption.trim() } : {}),
          }),
        });
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Не удалось переслать сообщение';
        setError(message);
        // Диалог ждёт ошибку, чтобы остаться открытым и показать её пользователю.
        throw new Error(message);
      }
    },
    [roomId],
  );

  const loadOlder = useCallback(async () => {
    if (!roomId || loadingOlderRef.current || !hasMoreRef.current) return;
    const before = oldestRef.current;
    if (!before) return;
    loadingOlderRef.current = true;
    setLoadingOlder(true);
    try {
      const page = await apiRequest<MessagePage>(
        `/rooms/${roomId}/messages?limit=${Limits.historyDefaultLimit}&before=${encodeURIComponent(before)}`,
      );
      applyMessages((prev) => prependMessages(page.messages, prev));
      hasMoreRef.current = page.hasMore;
      setHasMore(page.hasMore);
      if (page.messages.length > 0) {
        oldestRef.current = page.messages[0].createdAt;
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Не удалось загрузить историю',
      );
    } finally {
      loadingOlderRef.current = false;
      setLoadingOlder(false);
    }
  }, [applyMessages, roomId]);

  return {
    messages,
    loading,
    loadingOlder,
    hasMore,
    error,
    send,
    retry,
    loadOlder,
    edit,
    remove,
    toggleReaction,
    forward,
    reload,
  };
}

/** Локально переключает реакцию: добавляет/убирает id без обращения к серверу. */
function toggleLocal(
  reactions: MessageReaction[],
  emoji: string,
  userId: string,
  add: boolean,
): MessageReaction[] {
  const clone = reactions.map((r) => ({ emoji: r.emoji, userIds: [...r.userIds] }));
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