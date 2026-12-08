import { FormEvent, useEffect, useRef, useState } from 'react';
import { Limits, RoomType, type Room } from '@messenger/shared';
import { useAuth } from '../../lib/auth-context';
import { useChats } from '../../lib/chats-context';
import { usePresence } from '../../lib/presence-context';
import { useChatMessages, type UiMessage } from '../../hooks/useChats';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { GroupInfoDialog } from '../../components/GroupInfoDialog';
import { formatTime, toInitials } from '../../lib/format';

interface Props {
  room: Room;
  onBack: () => void;
}

function roomLabel(room: Room): string {
  if (room.type === RoomType.General) return room.name ?? 'general';
  if (room.type === RoomType.Group) return room.name ?? 'Группа';
  return room.peer?.username ?? 'Личка';
}

const TOP_THRESHOLD = 48;

export function MobileChatRoom({ room, onBack }: Props) {
  const { user } = useAuth();
  const { reload: reloadChats } = useChats();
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
  } = useChatMessages(room.id);
  const [text, setText] = useState('');
  const [pendingDelete, setPendingDelete] = useState<UiMessage | null>(null);
  const [replyTo, setReplyTo] = useState<UiMessage | null>(null);
  const [editing, setEditing] = useState<UiMessage | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [atBottom, setAtBottom] = useState(true);
  const [unread, setUnread] = useState(0);
  const [groupOpen, setGroupOpen] = useState(false);
  const listRef = useRef<HTMLDivElement | null>(null);
  const firstIdRef = useRef<string | null>(null);
  const prevHeightRef = useRef(0);
  const prevCountRef = useRef(0);
  const atBottomRef = useRef(true);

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
  }, [room.id]);

  function cancelContext() {
    setReplyTo(null);
    if (editing) setText('');
    setEditing(null);
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    const payload = text.trim();
    if (!payload) return;
    if (editing) {
      void edit(editing.id, payload);
      setEditing(null);
    } else {
      send(payload, replyTo);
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

  const label = roomLabel(room);
  const isPrivate = room.type === RoomType.Private;
  const isGroup = room.type === RoomType.Group;
  const peerOnline = isPrivate ? isOnline(room.id, room.peer?.id) : false;
  const trimmed = text.trim();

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
          <div className="mobile-avatar">
            {toInitials(label)}
            {peerOnline ? <span className="presence-dot" /> : null}
          </div>
          <div className="mobile-chat-header-info">
            <div className="name">{label}</div>
            <div className={`status ${isPrivate && peerOnline ? 'online' : ''}`}>
              {isPrivate
                ? peerOnline
                  ? 'в сети'
                  : 'не в сети'
                : isGroup
                  ? 'групповой чат'
                  : 'общий чат'}
            </div>
          </div>
          {isGroup ? (
            <button
              type="button"
              className="mobile-chat-manage"
              title="Участники группы"
              aria-label="Участники группы"
              onClick={() => setGroupOpen(true)}
            >
              <i className="fas fa-users" />
            </button>
          ) : null}
        </div>

        <div
          className="mobile-messages"
          ref={listRef}
          onScroll={handleScroll}
        >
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
                    className={`mobile-message ${mine ? 'sent' : 'received'} ${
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
                      <div className="mobile-message-author">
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
                    <span className="mobile-msg-time">
                      {m.pending ? (
                        <i className="fas fa-clock" title="Отправляется" />
                      ) : m.failed ? (
                        <button
                          type="button"
                          className="msg-retry"
                          onClick={() => retry(m.id)}
                        >
                          <i className="fas fa-exclamation-circle" /> Повторить
                        </button>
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
            className="chat-scroll-down mobile"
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
          <div className="composer-context mobile">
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

        <form className="mobile-composer" onSubmit={submit}>
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={editing ? 'Изменить сообщение...' : 'Сообщение...'}
            aria-label="Сообщение"
            maxLength={Limits.messageMax}
          />
          <button
            type="submit"
            className="mobile-send"
            disabled={!trimmed}
            aria-label="Отправить"
          >
            <i className="fas fa-paper-plane" />
          </button>
        </form>
      </div>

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
          room={room}
          onClose={() => setGroupOpen(false)}
          onChanged={() => {
            void reload();
            void reloadChats(room.id);
          }}
          onLeft={() => {
            setGroupOpen(false);
            onBack();
          }}
        />
      ) : null}
    </div>
  );
}
