import { FormEvent, useEffect, useRef, useState } from 'react';
import { Limits, RoomType } from '@messenger/shared';
import { useAuth } from '../lib/auth-context';
import { useChats } from '../lib/chats-context';
import { usePresence } from '../lib/presence-context';
import { useChatMessages, type UiMessage } from '../hooks/useChats';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { GroupInfoDialog } from '../components/GroupInfoDialog';
import { formatTime, toInitials } from '../lib/format';

function roomLabel(room: {
  type: string;
  name: string | null;
  peer: { username: string } | null;
}): string {
  if (room.type === RoomType.General) return room.name ?? 'general';
  if (room.type === RoomType.Group) return room.name ?? 'Группа';
  return room.peer?.username ?? 'Личка';
}

/** Сколько пикселей от верха считаем «у верха» — после этого догружаем историю. */
const TOP_THRESHOLD = 48;

export function ChatView() {
  const { user } = useAuth();
  const { activeRoom, reload: reloadChats, setActiveRoom } = useChats();
  const { isOnline } = usePresence();
  const {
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
    reload,
  } = useChatMessages(activeRoom?.id ?? null);
  const [text, setText] = useState('');
  const [pendingDelete, setPendingDelete] = useState<UiMessage | null>(null);
  const [replyTo, setReplyTo] = useState<UiMessage | null>(null);
  const [editing, setEditing] = useState<UiMessage | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [groupOpen, setGroupOpen] = useState(false);
  const [atBottom, setAtBottom] = useState(true);
  const [unread, setUnread] = useState(0);
  const listRef = useRef<HTMLDivElement | null>(null);
  const firstIdRef = useRef<string | null>(null);
  const prevHeightRef = useRef(0);
  const prevCountRef = useRef(0);
  const atBottomRef = useRef(true);

  // Догрузка истории вверх не должна «прыгать»: удерживаем позицию скролла.
  // Новое сообщение снизу — прокручиваем к низу, если мы там; иначе копим
  // счётчик непрочитанных и показываем кнопку «вниз».
  useEffect(() => {
    const el = listRef.current;
    if (!el) return;
    const count = messages.length;
    const firstId = messages[0]?.id ?? null;
    const prevFirst = firstIdRef.current;
    const grew = count - prevCountRef.current;
    firstIdRef.current = firstId;
    prevCountRef.current = count;
    const prepended = prevFirst !== null && prevFirst !== firstId;
    if (prepended) {
      el.scrollTop += el.scrollHeight - prevHeightRef.current;
      return;
    }
    if (grew <= 0) return;
    if (atBottomRef.current) {
      el.scrollTo({ top: el.scrollHeight });
    } else {
      setUnread((u) => u + grew);
    }
  }, [messages]);

  // Смена чата сбрасывает контекст ответа/редактирования и черновик.
  useEffect(() => {
    setReplyTo(null);
    setEditing(null);
    setText('');
  }, [activeRoom?.id]);

  const cancelContext = () => {
    setReplyTo(null);
    if (editing) setText('');
    setEditing(null);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') cancelContext();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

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
  const isPrivate = activeRoom.type === RoomType.Private;
  const isGroup = activeRoom.type === RoomType.Group;
  const peerOnline = isPrivate
    ? isOnline(activeRoom.id, activeRoom.peer?.id)
    : false;
  const trimmed = text.trim();
  const showCounter = text.length > Limits.messageMax - 500;

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!trimmed) return;
    if (editing) {
      void edit(editing.id, trimmed);
      setEditing(null);
    } else {
      send(trimmed, replyTo);
      setReplyTo(null);
    }
    setText('');
    scrollToBottom();
  }

  function startReply(m: UiMessage) {
    setEditing(null);
    setReplyTo(m);
  }

  function startEdit(m: UiMessage) {
    setReplyTo(null);
    setEditing(m);
    setText(m.text);
  }

  function scrollToBottom() {
    atBottomRef.current = true;
    setAtBottom(true);
    setUnread(0);
    const el = listRef.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
  }

  function handleScroll() {
    const el = listRef.current;
    if (!el) return;
    const distanceFromBottom =
      el.scrollHeight - el.clientHeight - el.scrollTop;
    const bottom = distanceFromBottom < TOP_THRESHOLD;
    if (bottom !== atBottomRef.current) {
      atBottomRef.current = bottom;
      setAtBottom(bottom);
    }
    if (bottom) setUnread(0);
    if (el.scrollTop < TOP_THRESHOLD && hasMore && !loadingOlder) {
      prevHeightRef.current = el.scrollHeight;
      void loadOlder();
    }
  }

  async function confirmDelete() {
    if (!pendingDelete) return;
    setDeleting(true);
    try {
      await remove(pendingDelete.id);
      setPendingDelete(null);
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="chat-open">
      <div className="chat-header">
        <div className="chat-header-avatar">
          {toInitials(label)}
          {peerOnline ? <span className="presence-dot" /> : null}
        </div>
        <div className="chat-header-info">
          <h3>{label}</h3>
          <p className={isPrivate && peerOnline ? 'online' : undefined}>
            {isPrivate
              ? peerOnline
                ? 'в сети'
                : 'не в сети'
              : isGroup
                ? 'групповой чат'
                : 'общий чат'}
          </p>
        </div>
        {isGroup ? (
          <div className="chat-header-actions">
            <button
              type="button"
              title="Участники группы"
              aria-label="Участники группы"
              onClick={() => setGroupOpen(true)}
            >
              <i className="fas fa-users" />
            </button>
          </div>
        ) : null}
      </div>

      <div className="chat-messages" ref={listRef} onScroll={handleScroll}>
        {error ? (
          <div className="banner error">
            <span>{error}</span>
            <button
              type="button"
              className="banner-retry"
              onClick={reload}
            >
              Повторить
            </button>
          </div>
        ) : null}

        {loading ? (
          <div className="empty">Загрузка истории…</div>
        ) : messages.length === 0 ? (
          <div className="empty">Пока нет сообщений. Напиши первым.</div>
        ) : (
          <>
            {hasMore ? (
              <button
                type="button"
                className="load-older"
                onClick={() => {
                  const el = listRef.current;
                  if (el) prevHeightRef.current = el.scrollHeight;
                  void loadOlder();
                }}
                disabled={loadingOlder}
              >
                {loadingOlder ? 'Загрузка…' : 'Загрузить историю'}
              </button>
            ) : null}

            {messages.map((m) => {
              const mine = m.authorId === user.id;
              return (
                <div
                  key={m.id}
                  className={`message ${mine ? 'sent' : 'received'} ${
                    m.failed ? 'failed' : ''
                  }`}
                  onContextMenu={
                    mine && !m.pending && !m.failed
                      ? (e) => {
                          e.preventDefault();
                          setPendingDelete(m);
                        }
                      : undefined
                  }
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
                  {m.replyTo ? (
                    <div className="msg-reply">
                      <span className="msg-reply-author">
                        @{m.replyTo.authorUsername}
                      </span>
                      <span className="msg-reply-text">{m.replyTo.text}</span>
                    </div>
                  ) : null}
                  <div>{m.text}</div>
                  <span className="msg-time">
                    {m.pending ? (
                      <i className="fas fa-clock" title="Отправляется" />
                    ) : m.failed ? (
                      <>
                        <i className="fas fa-exclamation-circle" />{' '}
                        <button
                          type="button"
                          className="msg-retry"
                          onClick={() => retry(m.id)}
                        >
                          Повторить
                        </button>
                      </>
                    ) : (
                      <>
                        {formatTime(m.createdAt)}
                        {m.editedAt ? (
                          <span className="msg-edited"> · изменено</span>
                        ) : null}
                      </>
                    )}
                  </span>
                  {!m.pending && !m.failed ? (
                    <div className="msg-actions">
                      <button
                        type="button"
                        className="msg-action"
                        title="Ответить"
                        aria-label="Ответить"
                        onClick={() => startReply(m)}
                      >
                        <i className="fas fa-reply" />
                      </button>
                      {mine ? (
                        <>
                          <button
                            type="button"
                            className="msg-action"
                            title="Изменить"
                            aria-label="Изменить сообщение"
                            onClick={() => startEdit(m)}
                          >
                            <i className="fas fa-pen" />
                          </button>
                          <button
                            type="button"
                            className="msg-action msg-delete"
                            title="Удалить сообщение"
                            aria-label="Удалить сообщение"
                            onClick={() => setPendingDelete(m)}
                          >
                            <i className="fas fa-trash" />
                          </button>
                        </>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              );
            })}
          </>
        )}
      </div>

      {!atBottom ? (
        <button
          type="button"
          className="chat-scroll-down"
          onClick={scrollToBottom}
          aria-label="К последним сообщениям"
        >
          <i className="fas fa-chevron-down" />
          {unread > 0 ? (
            <span className="chat-scroll-badge">
              {unread > 99 ? '99+' : unread}
            </span>
          ) : null}
        </button>
      ) : null}

      {replyTo || editing ? (
        <div className="composer-context">
          <div className="composer-context-body">
            <span className="composer-context-title">
              {editing
                ? 'Изменение сообщения'
                : `Ответ @${replyTo?.authorUsername ?? ''}`}
            </span>
            <span className="composer-context-text">
              {editing ? editing.text : replyTo?.text}
            </span>
          </div>
          <button
            type="button"
            className="composer-context-cancel"
            aria-label="Отменить"
            title="Отменить"
            onClick={cancelContext}
          >
            <i className="fas fa-times" />
          </button>
        </div>
      ) : null}

      <form className="chat-input-area" onSubmit={submit}>
        <div className="composer-field">
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={editing ? 'Изменить сообщение...' : 'Сообщение...'}
            aria-label="Сообщение"
            maxLength={Limits.messageMax}
          />
          {showCounter ? (
            <span
              className={`composer-counter ${
                text.length >= Limits.messageMax ? 'full' : ''
              }`}
            >
              {text.length}/{Limits.messageMax}
            </span>
          ) : null}
        </div>
        <button type="submit" className="send-btn" disabled={!trimmed}>
          <i className="fas fa-paper-plane" />
          <span>Отправить</span>
        </button>
      </form>

      <ConfirmDialog
        open={!!pendingDelete}
        title="Удалить сообщение?"
        message="Сообщение будет удалено у всех участников чата."
        confirmLabel="Удалить"
        cancelLabel="Отмена"
        destructive
        loading={deleting}
        onConfirm={() => void confirmDelete()}
        onCancel={() => {
          if (!deleting) setPendingDelete(null);
        }}
      />

      {isGroup ? (
        <GroupInfoDialog
          open={groupOpen}
          room={activeRoom}
          onClose={() => setGroupOpen(false)}
          onChanged={() => void reloadChats(activeRoom.id)}
          onLeft={() => {
            setGroupOpen(false);
            setActiveRoom(null);
          }}
        />
      ) : null}
    </div>
  );
}
