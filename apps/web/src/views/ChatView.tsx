import { FormEvent, useEffect, useRef, useState } from 'react';
import { RoomType } from '@messenger/shared';
import { useAuth } from '../lib/auth-context';
import { useChats } from '../lib/chats-context';
import { useChatMessages } from '../hooks/useChats';
import { formatTime, toInitials } from '../lib/format';

function roomLabel(room: {
  type: string;
  name: string | null;
  peer: { username: string } | null;
}): string {
  if (room.type === RoomType.General) return room.name ?? 'general';
  return room.peer?.username ?? 'Личка';
}

export function ChatView() {
  const { user } = useAuth();
  const { activeRoom } = useChats();
  const { messages, loading, error, send } = useChatMessages(
    activeRoom?.id ?? null,
  );
  const [text, setText] = useState('');
  const listRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  }, [messages]);

  if (!activeRoom) {
    return (
      <div className="chat-empty">
        <i
          className="fas fa-comments"
          style={{ fontSize: 64, color: '#f3e8ff' }}
        />
        <h3>Выберите чат</h3>
        <p>Откройте список чатов и выберите собеседника</p>
      </div>
    );
  }

  const label = roomLabel(activeRoom);

  function submit(event: FormEvent) {
    event.preventDefault();
    const payload = text.trim();
    if (!payload) return;
    send(payload);
    setText('');
  }

  return (
    <div className="chat-open">
      <div className="chat-header">
        <div className="chat-header-avatar">{toInitials(label)}</div>
        <div className="chat-header-info">
          <h3>{label}</h3>
          <p>
            {activeRoom.type === RoomType.Private
              ? 'личный чат'
              : 'общий чат'}
          </p>
        </div>
        <div className="chat-header-actions">
          <button type="button" title="Позвонить">
            <i className="fas fa-phone-alt" />
          </button>
          <button type="button" title="Профиль">
            <i className="fas fa-info-circle" />
          </button>
        </div>
      </div>

      <div className="chat-messages" ref={listRef}>
        {error ? <div className="banner error">{error}</div> : null}
        {loading ? (
          <div className="empty">Загрузка истории…</div>
        ) : messages.length === 0 ? (
          <div className="empty">Пока нет сообщений. Напиши первым.</div>
        ) : (
          messages.map((m) => {
            const mine = m.authorId === user.id;
            return (
              <div
                key={m.id}
                className={`message ${mine ? 'sent' : 'received'}`}
              >
                {!mine ? (
                  <div
                    style={{
                      fontSize: 11,
                      fontWeight: 600,
                      opacity: 0.7,
                      marginBottom: 2,
                    }}
                  >
                    @{m.authorUsername}
                  </div>
                ) : null}
                <div>{m.text}</div>
                <span className="msg-time">{formatTime(m.createdAt)}</span>
              </div>
            );
          })
        )}
      </div>

      <form className="chat-input-area" onSubmit={submit}>
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Сообщение..."
          aria-label="Сообщение"
        />
        <button
          type="submit"
          className="send-btn"
          disabled={!text.trim()}
        >
          <i className="fas fa-paper-plane" />
          <span>Отправить</span>
        </button>
      </form>
    </div>
  );
}