import { ChangeEvent, FormEvent, useEffect, useRef, useState } from 'react';
import { Limits, RoomType, WsEvents, type Attachment, type TypingPayload } from '@messenger/shared';
import { getSocket } from '../lib/socket';
import { useAuth } from '../lib/auth-context';
import { useChats } from '../lib/chats-context';
import { usePresence } from '../lib/presence-context';
import { useChatMessages, type UiMessage } from '../hooks/useChats';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { ForwardDialog } from '../components/ForwardDialog';
import { GroupInfoDialog } from '../components/GroupInfoDialog';
import { MessageContent } from '../components/MessageContent';
import { toInitials } from '../lib/format';
import { uploadAttachment, formatSize } from '../lib/upload';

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
    toggleReaction,
    forward,
    reload,
  } = useChatMessages(activeRoom?.id ?? null);
  const [text, setText] = useState('');
  const [pendingDelete, setPendingDelete] = useState<UiMessage | null>(null);
  const [replyTo, setReplyTo] = useState<UiMessage | null>(null);
  const [editing, setEditing] = useState<UiMessage | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [groupOpen, setGroupOpen] = useState(false);
  const [forwardFor, setForwardFor] = useState<UiMessage | null>(null);
  const [attachment, setAttachment] = useState<Attachment | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [atBottom, setAtBottom] = useState(true);
  const [unread, setUnread] = useState(0);
  const [typingUsers, setTypingUsers] = useState<string[]>([]);
  const lastTypingSentRef = useRef(0);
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
    setAttachment(null);
    setUploadError(null);
    setTypingUsers([]);
  }, [activeRoom?.id]);

  // Индикатор "печатает..." (WS).
  useEffect(() => {
    const socket = getSocket();
    if (!socket || !activeRoom) return;
    const onTyping = (p: TypingPayload) => {
      if (p.roomId !== activeRoom.id || p.userId === user.id) return;
      setTypingUsers((prev) => {
        if (p.isTyping) return prev.includes(p.username) ? prev : [...prev, p.username];
        return prev.filter((n) => n !== p.username);
      });
      if (p.isTyping) {
        setTimeout(() => setTypingUsers((prev) => prev.filter((n) => n !== p.username)), 3500);
      }
    };
    socket.on(WsEvents.Typing, onTyping);
    return () => {
      socket.off(WsEvents.Typing, onTyping);
    };
  }, [activeRoom?.id, user.id]);

  function emitTyping(isTyping: boolean) {
    const socket = getSocket();
    if (!socket || !activeRoom) return;
    const now = Date.now();
    if (isTyping && now - lastTypingSentRef.current < 1500) return;
    lastTypingSentRef.current = now;
    socket.emit(WsEvents.Typing, { roomId: activeRoom.id, isTyping });
  }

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
    if (!trimmed && !attachment) return;
    if (editing) {
      void edit(editing.id, trimmed);
      setEditing(null);
    } else {
      send(trimmed, replyTo, attachment);
      setReplyTo(null);
      setAttachment(null);
    }
    setText('');
    emitTyping(false);
    scrollToBottom();
  }

  function startReply(m: UiMessage) {
    setEditing(null);
    setReplyTo(m);
  }

  function startEdit(m: UiMessage) {
    setReplyTo(null);
    setAttachment(null);
    setEditing(m);
    setText(m.text);
  }

  async function onPickFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setUploading(true);
    setUploadError(null);
    try {
      setAttachment(await uploadAttachment(file));
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : 'Не удалось загрузить файл',
      );
    } finally {
      setUploading(false);
    }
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
            {typingUsers.length > 0
              ? typingUsers.length === 1
                ? `${typingUsers[0]} печатает…`
                : 'Несколько человек печатают…'
              : isPrivate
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
                  <MessageContent
                    message={m}
                    mine={mine}
                    myId={user.id}
                    variant="desktop"
                    onReply={startReply}
                    onEdit={startEdit}
                    onDelete={setPendingDelete}
                    onToggleReaction={(msg, emoji) =>
                      void toggleReaction(msg.id, emoji)
                    }
                    onForward={setForwardFor}
                    onRetry={retry}
                  />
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

      {attachment || uploading || uploadError ? (
        <div className="composer-attachment">
          {uploading ? (
            <span className="composer-attachment-uploading">
              <i className="fas fa-spinner fa-spin" /> Загрузка файла…
            </span>
          ) : attachment ? (
            <>
              <i className="fas fa-paperclip" />
              <span className="composer-attachment-name">{attachment.name}</span>
              <span className="composer-attachment-size">
                {formatSize(attachment.size)}
              </span>
              <button
                type="button"
                className="composer-attachment-remove"
                aria-label="Убрать вложение"
                title="Убрать вложение"
                onClick={() => setAttachment(null)}
              >
                <i className="fas fa-times" />
              </button>
            </>
          ) : null}
          {uploadError ? (
            <span className="composer-attachment-error">{uploadError}</span>
          ) : null}
        </div>
      ) : null}

      <form className="chat-input-area" onSubmit={submit}>
        <input
          ref={fileRef}
          type="file"
          className="file-input-hidden"
          onChange={(e) => void onPickFile(e)}
        />
        <button
          type="button"
          className="attach-btn"
          title="Прикрепить файл"
          aria-label="Прикрепить файл"
          disabled={uploading || !!editing}
          onClick={() => fileRef.current?.click()}
        >
          <i className="fas fa-paperclip" />
        </button>
        <div className="composer-field">
          <input
            value={text}
            onChange={(e) => { setText(e.target.value); emitTyping(e.target.value.trim().length > 0); }}
            onBlur={() => emitTyping(false)}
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
        <button
          type="submit"
          className="send-btn"
          disabled={(!trimmed && !attachment) || uploading}
        >
          <i className="fas fa-paper-plane" />
          <span>Отправить</span>
        </button>
      </form>

      <ForwardDialog
        open={forwardFor !== null}
        messageId={forwardFor?.id ?? null}
        currentRoomId={activeRoom.id}
        onClose={() => setForwardFor(null)}
        onForward={(id, toRoomId) => forward(id, toRoomId)}
      />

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
