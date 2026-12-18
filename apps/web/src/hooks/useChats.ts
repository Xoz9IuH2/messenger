import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  Attachment,
  Message,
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

  /** Выбор чата: сразу обнуляем его счётчик и отмечаем прочитанным на сервере. */
  const selectRoom = useCallback(
    (room: Room | null) => {
      setActiveRoom(room);
      if (room) markRead(room.id);
    },
    [markRead],
  );

  return {
    rooms,
    activeRoom,
    loading,
    error,
    setActiveRoom: selectRoom,
    reload: load,
  };
}

export interface UseChatMessages {
  messages: UiMessage[];
  loading: boolean;
  loadingOlder: boolean;
  hasMore: boolean;
  error: string | null;
  send: (text: string, replyTo?: Message | null, attachment?: Attachment | null) => void;
  retry: (id: string) => void;
  loadOlder: () => Promise<void>;
  edit: (id: string, text: string) => Promise<void>;
  remove: (id: string) => Promise<void>;
  toggleReaction: (id: string, emoji: string) => Promise<void>;
  forward: (id: string, toRoomId: string) => Promise<void>;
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
          const idx = messagesRef.current.findIndex(
            (x) => x.pending && x.text === m.text,
          );
          if (idx >= 0) {
            pendingRef.current.delete(messagesRef.current[idx].id);
            applyMessages((prev) => prev.map((x, i) => (i === idx ? m : x)));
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

      socket.on(WsEvents.MessageNew, handleNew);
      socket.on(WsEvents.Error, handleError);
      socket.on(WsEvents.MessageUpdated, handleUpdated);
      socket.on(WsEvents.MessageStatus, handleStatus);

      flushPending();

      detachSocket = () => {
        const s = socketRef.current;
        if (s && handleNew) s.off(WsEvents.MessageNew, handleNew);
        if (s && handleError) s.off(WsEvents.Error, handleError);
        if (s && handleUpdated) s.off(WsEvents.MessageUpdated, handleUpdated);
        if (s) s.off(WsEvents.MessageStatus, handleStatus);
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
    (text: string, replyTo?: Message | null, attachment?: Attachment | null) => {
      if (!roomId) return;
      const trimmed = text.trim();
      if (!trimmed && !attachment) return;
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
              text: truncateReply(replyTo.text),
            }
          : null,
        reactions: [],
        attachment: attachment ?? null,
        forwardedFrom: null,
        deliveredAt: null,
        readAt: null,
        pending: true,
      };
      pendingRef.current.set(tempId, {
        text: trimmed,
        replyToId: replyTo?.id,
        attachmentId: attachment?.id,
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
      const backup = messagesRef.current;
      applyMessages((prev) =>
        prev.map((m) =>
          m.id === id ? { ...m, text: trimmed, editedAt: new Date().toISOString() } : m,
        ),
      );
      try {
        await apiRequest<Message>(`/rooms/${roomId}/messages/${id}`, {
          method: 'PATCH',
          body: JSON.stringify({ text: trimmed }),
        });
      } catch (err) {
        applyMessages(() => backup);
        setError(
          err instanceof Error ? err.message : 'Не удалось изменить сообщение',
        );
      }
    },
    [applyMessages, roomId],
  );

  const remove = useCallback(
    async (id: string) => {
      if (!roomId) return;
      const backup = messagesRef.current;
      applyMessages((prev) => prev.filter((m) => m.id !== id));
      try {
        await apiRequest<void>(`/rooms/${roomId}/messages/${id}`, {
          method: 'DELETE',
        });
      } catch (err) {
        applyMessages(() => backup);
        setError(
          err instanceof Error ? err.message : 'Не удалось удалить сообщение',
        );
      }
    },
    [applyMessages, roomId],
  );

  /** Поставить/снять свою реакцию. Оптимистично, с откатом при ошибке. */
  const toggleReaction = useCallback(
    async (id: string, emoji: string) => {
      if (!roomId) return;
      const msg = messagesRef.current.find((m) => m.id === id);
      if (!msg) return;
      const me = myIdRef.current;
      const mine =
        msg.reactions.find((r) => r.emoji === emoji)?.userIds.includes(me) ??
        false;
      const backup = messagesRef.current;
      applyMessages((prev) =>
        prev.map((m) =>
          m.id === id ? { ...m, reactions: toggleLocal(m.reactions, emoji, me, !mine) } : m,
        ),
      );
      try {
        await apiRequest<Message>(
          `/rooms/${roomId}/messages/${id}/reactions${mine ? `/${encodeURIComponent(emoji)}` : ''}`,
          mine ? { method: 'DELETE' } : { method: 'POST', body: JSON.stringify({ emoji }) },
        );
      } catch (err) {
        applyMessages(() => backup);
        setError(err instanceof Error ? err.message : 'Не удалось поставить реакцию');
      }
    },
    [applyMessages, roomId],
  );

  /** Переслать сообщение в другой чат. Появляется там по событию message:new. */
  const forward = useCallback(
    async (id: string, toRoomId: string) => {
      if (!roomId) return;
      try {
        await apiRequest<Message>(`/rooms/${roomId}/messages/${id}/forward`, {
          method: 'POST',
          body: JSON.stringify({ toRoomId }),
        });
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Не удалось переслать сообщение');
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

/** Текст цитаты для оптимистичного превью: тот же предел, что и на сервере. */
function truncateReply(text: string): string {
  return text.length > Limits.replyPreviewMax
    ? `${text.slice(0, Limits.replyPreviewMax - 1)}…`
    : text;
}