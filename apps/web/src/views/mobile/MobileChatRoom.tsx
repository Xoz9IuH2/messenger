import { FormEvent, useEffect, useRef, useState } from 'react';
import { RoomType, type Room } from '@messenger/shared';
import { useAuth } from '../../lib/auth-context';
import { useChatMessages } from '../../hooks/useChats';
import { formatTime, toInitials } from '../../lib/format';

interface Props {
  room: Room;
  onBack: () => void;
}

function roomLabel(room: Room): string {
  if (room.type === RoomType.General) return room.name ?? 'general';
  return room.peer?.username ?? 'Личка';
}

export function MobileChatRoom({ room, onBack }: Props) {
  const { user } = useAuth();
  const { messages, loading, error, send } = useChatMessages(room.id);
  const [text, setText] = useState('');
  const listRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  }, [messages]);

  function submit(event: FormEvent) {
    event.preventDefault();
    const payload = text.trim();
    if (!payload) return;
    send(payload);
    setText('');
  }

  const label = roomLabel(room);

  return (
    <div className="mobile-app">
      <div className="mobile-screen">
        <div className="mobile-chat-header">
          <button
            type="button"
            className="mobile-back"
            onClick={onBack}
            aria-label="Назад"
          >
            <i className="fas fa-chevron-left" />
          </button>
          <div className="mobile-avatar">{toInitials(label)}</div>
          <div className="mobile-chat-header-info">
            <div className="name">{label}</div>
            <div className="status">
              {room.type === RoomType.Private ? 'личный чат' : 'общий чат'}
            </div>
          </div>
          <button
            type="button"
            className="mobile-back"
            aria-label="Позвонить"
          >
            <i className="fas fa-phone-alt" style={{ color: 'var(--primary)' }} />
          </button>
        </div>

        <div className="mobile-messages" ref={listRef}>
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
                  className={`mobile-message ${mine ? 'sent' : 'received'}`}
                >
                  {!mine ? (
                    <div className="mobile-message-author">
                      @{m.authorUsername}
                    </div>
                  ) : null}
                  <div>{m.text}</div>
                  <span className="mobile-msg-time">
                    {formatTime(m.createdAt)}
                  </span>
                </div>
              );
            })
          )}
        </div>

        <form className="mobile-composer" onSubmit={submit}>
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Сообщение..."
            aria-label="Сообщение"
          />
          <button
            type="submit"
            className="mobile-send"
            disabled={!text.trim()}
            aria-label="Отправить"
          >
            <i className="fas fa-paper-plane" />
          </button>
        </form>
      </div>
    </div>
  );
}