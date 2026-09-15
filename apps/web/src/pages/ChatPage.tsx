import { FormEvent, useEffect, useRef, useState } from 'react';
import { io, Socket } from 'socket.io-client';
import { WsEvents, type Message } from '@messenger/shared';
import { API_URL } from '../config';

const DEFAULT_ROOM = 'general';

function loadName() {
  return localStorage.getItem('messenger.username') ?? '';
}

export function ChatPage() {
  const [username, setUsername] = useState(loadName);
  const [roomId, setRoomId] = useState(DEFAULT_ROOM);
  const [joinedRoom, setJoinedRoom] = useState(DEFAULT_ROOM);
  const [text, setText] = useState('');
  const [messages, setMessages] = useState<Message[]>([]);
  const [connected, setConnected] = useState(false);
  const [selfId, setSelfId] = useState('');
  const socketRef = useRef<Socket | null>(null);
  const activeRoom = useRef(DEFAULT_ROOM);
  const listRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const socket = io(API_URL || undefined, { transports: ['websocket'] });
    socketRef.current = socket;
    socket.on('connect', () => {
      setConnected(true);
      setSelfId(socket.id ?? '');
      socket.emit(WsEvents.RoomJoin, activeRoom.current);
    });
    socket.on('disconnect', () => {
      setConnected(false);
      setSelfId('');
    });
    socket.on(WsEvents.MessageNew, (message: Message) => {
      if (message.roomId === activeRoom.current) {
        setMessages((prev) => [...prev.slice(-499), message]);
      }
    });
    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, []);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  }, [messages]);

  const status = connected ? 'онлайн' : 'оффлайн';

  function persistName(value: string) {
    setUsername(value);
    localStorage.setItem('messenger.username', value);
  }

  function joinRoom(event: FormEvent) {
    event.preventDefault();
    const socket = socketRef.current;
    const nextRoom = roomId.trim() || DEFAULT_ROOM;
    if (!socket?.connected || nextRoom === joinedRoom) return;
    activeRoom.current = nextRoom;
    socket.emit(WsEvents.RoomLeave, joinedRoom);
    socket.emit(WsEvents.RoomJoin, nextRoom);
    setJoinedRoom(nextRoom);
    setRoomId(nextRoom);
    setMessages([]);
  }

  function sendMessage(event: FormEvent) {
    event.preventDefault();
    const socket = socketRef.current;
    const payload = text.trim();
    if (!socket?.connected || !payload) return;
    const prefix = username.trim() ? `${username.trim()}: ` : '';
    socket.emit(WsEvents.MessageSend, { roomId: joinedRoom, text: `${prefix}${payload}` });
    setText('');
  }

  return (
    <section className="panel">
      <header className="panel-header">
        <div>
          <h1>Чат</h1>
          <p>
            Комната <strong>{joinedRoom}</strong> · {status}
          </p>
        </div>
      </header>

      <form className="toolbar" onSubmit={joinRoom}>
        <input
          value={username}
          onChange={(e) => persistName(e.target.value)}
          placeholder="Имя"
          aria-label="Имя"
        />
        <input
          value={roomId}
          onChange={(e) => setRoomId(e.target.value)}
          placeholder="Комната"
          aria-label="Комната"
        />
        <button type="submit" disabled={!connected}>Войти</button>
      </form>

      <div className="messages" ref={listRef}>
        {messages.length === 0 ? (
          <div className="empty">Пока нет сообщений. Напиши первым.</div>
        ) : (
          messages.map((message) => (
            <article
              key={message.id}
              className={message.authorId === selfId ? 'bubble mine' : 'bubble'}
            >
              <div className="bubble-meta">{message.authorId.slice(0, 6)}</div>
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
        />
        <button type="submit" disabled={!connected || !text.trim()}>
          Отправить
        </button>
      </form>
    </section>
  );
}
