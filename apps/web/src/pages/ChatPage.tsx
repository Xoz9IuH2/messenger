import { FormEvent, useEffect, useRef, useState } from 'react';
import { io, Socket } from 'socket.io-client';
import {
  Limits,
  RoomType,
  WsEvents,
  type Message,
  type MessagePage,
  type Room,
  type UserPreview,
  type WsError,
} from '@messenger/shared';
import { API_URL } from '../config';
import { apiRequest } from '../lib/api';
import { useAuth } from '../lib/auth-context';

function roomLabel(room: Room): string {
  if (room.type === RoomType.General) return room.name ?? 'general';
  return room.peer?.username ?? 'Личка';
}

export function ChatPage() {
  const { user, token } = useAuth();
  const [rooms, setRooms] = useState<Room[]>([]);
  const [activeRoom, setActiveRoom] = useState<Room | null>(null);
  const [query, setQuery] = useState('');
  const [hits, setHits] = useState<UserPreview[]>([]);
  const [text, setText] = useState('');
  const [messages, setMessages] = useState<Message[]>([]);
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const socketRef = useRef<Socket | null>(null);
  const activeRoomId = useRef<string | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);

  async function loadRooms(preferredId?: string) {
    const list = await apiRequest<Room[]>('/rooms');
    setRooms(list);
    const next =
      list.find((room) => room.id === preferredId) ??
      list.find((room) => room.id === activeRoomId.current) ??
      list.find((room) => room.type === RoomType.General) ??
      list[0] ??
      null;
    setActiveRoom(next);
    return next;
  }

  async function loadHistory(roomId: string) {
    const page = await apiRequest<MessagePage>(`/rooms/${roomId}/messages`);
    setMessages(page.messages);
  }

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const room = await loadRooms();
        if (!cancelled && room) await loadHistory(room.id);
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Не удалось загрузить чаты');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const socket = io(API_URL || undefined, {
      transports: ['websocket'],
      auth: { token },
    });
    socketRef.current = socket;
    socket.on('connect', () => {
      setConnected(true);
      if (activeRoomId.current) socket.emit(WsEvents.RoomJoin, activeRoomId.current);
    });
    socket.on('disconnect', () => setConnected(false));
    socket.on(WsEvents.MessageNew, (message: Message) => {
      if (message.roomId === activeRoomId.current) {
        setMessages((prev) => [...prev.slice(-499), message]);
      }
      setRooms((prev) => {
        const next = prev.map((room) =>
          room.id === message.roomId
            ? {
                ...room,
                lastMessage: {
                  id: message.id,
                  text: message.text,
                  createdAt: message.createdAt,
                  authorUsername: message.authorUsername,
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
    });
    socket.on(WsEvents.Error, (payload: WsError) => {
      setError(payload.message);
    });
    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, [token]);

  useEffect(() => {
    activeRoomId.current = activeRoom?.id ?? null;
    const socket = socketRef.current;
    if (socket?.connected && activeRoom) {
      socket.emit(WsEvents.RoomJoin, activeRoom.id);
    }
  }, [activeRoom]);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  }, [messages]);

  useEffect(() => {
    const value = query.trim();
    if (value.length < Limits.searchMinQuery) {
      setHits([]);
      return;
    }
    const timer = setTimeout(() => {
      void apiRequest<UserPreview[]>(`/users?q=${encodeURIComponent(value)}`)
        .then(setHits)
        .catch((err: unknown) => {
          setError(err instanceof Error ? err.message : 'Поиск не удался');
        });
    }, 250);
    return () => clearTimeout(timer);
  }, [query]);

  async function openRoom(room: Room) {
    setError(null);
    const previous = activeRoomId.current;
    if (previous && previous !== room.id) {
      socketRef.current?.emit(WsEvents.RoomLeave, previous);
    }
    setActiveRoom(room);
    await loadHistory(room.id);
  }

  async function startDirect(username: string) {
    setError(null);
    try {
      const room = await apiRequest<Room>('/rooms/direct', {
        method: 'POST',
        body: JSON.stringify({ username }),
      });
      setQuery('');
      setHits([]);
      await loadRooms(room.id);
      await openRoom(room);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось открыть личку');
    }
  }

  function sendMessage(event: FormEvent) {
    event.preventDefault();
    const socket = socketRef.current;
    const payload = text.trim();
    if (!socket?.connected || !payload || !activeRoom) return;
    socket.emit(WsEvents.MessageSend, { roomId: activeRoom.id, text: payload });
    setText('');
  }

  const status = connected ? 'онлайн' : 'оффлайн';

  return (
    <section className="panel chat-layout">
      <aside className="room-list">
        <h2>Чаты</h2>
        <form
          className="direct-form"
          onSubmit={(event) => {
            event.preventDefault();
            const username = query.trim();
            if (username) void startDirect(username);
          }}
        >
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Найти пользователя"
            aria-label="Поиск пользователя"
          />
          {hits.length > 0 ? (
            <ul className="search-hits">
              {hits.map((hit) => (
                <li key={hit.id}>
                  <button type="button" onClick={() => void startDirect(hit.username)}>
                    {hit.username}
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
        </form>
        {rooms.map((room) => (
          <button
            key={room.id}
            type="button"
            className={room.id === activeRoom?.id ? 'room-item active' : 'room-item'}
            onClick={() => void openRoom(room)}
          >
            <span className="room-name">{roomLabel(room)}</span>
            <span className="room-preview">{room.lastMessage?.text ?? 'Нет сообщений'}</span>
          </button>
        ))}
      </aside>

      <div className="chat-main">
        <header className="panel-header">
          <div>
            <h1>{activeRoom ? roomLabel(activeRoom) : 'Чат'}</h1>
            <p>{status}</p>
          </div>
        </header>
        {error ? <div className="banner error">{error}</div> : null}
        <div className="messages" ref={listRef}>
          {!activeRoom ? (
            <div className="empty">Нет доступных чатов</div>
          ) : messages.length === 0 ? (
            <div className="empty">Пока нет сообщений. Напиши первым.</div>
          ) : (
            messages.map((message) => (
              <article
                key={message.id}
                className={message.authorId === user.id ? 'bubble mine' : 'bubble'}
              >
                <div className="bubble-meta">{message.authorUsername || message.authorId.slice(0, 6)}</div>
                <div>{message.text}</div>
              </article>
            ))
          )}
        </div>
        <form className="composer" onSubmit={sendMessage}>
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Сообщение..."
            aria-label="Сообщение"
            disabled={!activeRoom}
          />
          <button type="submit" disabled={!connected || !activeRoom || !text.trim()}>
            Отправить
          </button>
        </form>
      </div>
    </section>
  );
}
