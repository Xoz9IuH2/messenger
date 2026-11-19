import { useCallback, useEffect, useRef, useState } from 'react';
import { apiRequest } from '../lib/api';
import { getToken, getUser } from '../lib/auth-storage';
import { errorMessage } from '../lib/error-message';
import {
  Limits,
  type AuthUser,
  type Room,
  type RoomPeer,
  type UserPreview,
} from '@messenger/shared';

export interface ContactItem {
  roomId: string;
  peer: RoomPeer;
  lastMessageText: string;
  lastMessageAt: string;
}

export type SearchState =
  | { kind: 'idle' }
  | { kind: 'typing' }
  | { kind: 'loading' }
  | { kind: 'found'; user: UserPreview }
  | { kind: 'not_found' }
  | { kind: 'self' }
  | { kind: 'error'; message: string };

// --- Поиск пользователей ---

export function useUserSearch(query: string) {
  const [state, setState] = useState<SearchState>({ kind: 'idle' });
  const [myUsername, setMyUsername] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const reqId = useRef(0);

  useEffect(() => {
    (async () => {
      const me = await getUser<AuthUser>();
      if (me) setMyUsername(me.username);
    })();
  }, []);

  useEffect(() => {
    if (timer.current) {
      clearTimeout(timer.current);
      timer.current = null;
    }

    const trimmed = query.trim().replace(/^@+/, '');

    if (trimmed.length === 0) {
      setState({ kind: 'idle' });
      return;
    }
    if (trimmed.length < Limits.searchMinQuery) {
      setState({ kind: 'typing' });
      return;
    }
    if (myUsername && trimmed.toLowerCase() === myUsername.toLowerCase()) {
      setState({ kind: 'self' });
      return;
    }

    setState({ kind: 'typing' });

    const localReqId = ++reqId.current;
    timer.current = setTimeout(async () => {
      setState({ kind: 'loading' });
      try {
        const token = await getToken();
        if (!token) {
          setState({ kind: 'error', message: 'Нужно войти' });
          return;
        }
        const users = await apiRequest<UserPreview[]>(
          `/users?q=${encodeURIComponent(trimmed)}`,
          { token },
        );
        if (localReqId !== reqId.current) return;
        if (users.length === 0) {
          setState({ kind: 'not_found' });
        } else {
          setState({ kind: 'found', user: users[0] });
        }
      } catch (e: unknown) {
        if (localReqId !== reqId.current) return;
        setState({ kind: 'error', message: errorMessage(e, 'Ошибка поиска') });
      }
    }, 400);

    return () => {
      if (timer.current) {
        clearTimeout(timer.current);
        timer.current = null;
      }
    };
  }, [query, myUsername]);

  return { state };
}

// --- Мои контакты (лички) ---

function roomToContact(room: Room): ContactItem | null {
  if (room.type !== 'private' || !room.peer) return null;
  return {
    roomId: room.id,
    peer: room.peer,
    lastMessageText: room.lastMessage?.text ?? '',
    lastMessageAt: room.lastMessage?.createdAt ?? '',
  };
}

export function useContacts() {
  const [contacts, setContacts] = useState<ContactItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    console.log('[useContacts] load start');   // ← ЛОГ 1
    setLoading(true);
    setError(null);
    try {
      const token = await getToken();
      if (!token) {
        setContacts([]);
        setError('Нужно войти');
        return;
      }
      const rooms = await apiRequest<Room[]>('/rooms', { token });
            console.log('[useContacts] rooms from server:', rooms.length);   // ← ЛОГ 2

      const items = rooms
        .map(roomToContact)
        .filter((x): x is ContactItem => x !== null);
              console.log('[useContacts] contacts after filter:', items.length);   // ← ЛОГ 3

      setContacts(items);
    } catch (e: unknown) {
      setError(errorMessage(e, 'Не удалось загрузить контакты'));
      setContacts([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  return { contacts, loading, error, reload: load };
}

// --- Действия ---

export async function createDirectRoom(username: string): Promise<Room> {
  const token = await getToken();
  if (!token) throw new Error('Нужно войти');
  return apiRequest<Room>('/rooms/direct', {
    method: 'POST',
    body: { username },
    token,
  });
}

/**
 * Удаление контакта (лички).
 * Бэкенд разрешает любому участнику удалить личку — комната пропадает у обоих.
 * Для general и групп — только владелец, но их здесь не удаляем.
 */
export async function leaveContact(room: { id: string }): Promise<void> {
  const token = await getToken();
  if (!token) throw new Error('Нужно войти');

  await apiRequest<void>(`/rooms/${room.id}`, {
    method: 'DELETE',
    token,
  });
}