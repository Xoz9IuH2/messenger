import { ChangeEvent, FormEvent, useEffect, useRef, useState } from 'react';
import {
  Limits,
  RoomType,
  WsEvents,
  messagePreviewText,
  type Attachment,
  type TypingPayload,
} from '@messenger/shared';
import { getSocket } from '../lib/socket';
import { useAuth } from '../lib/auth-context';
import { useChats } from '../lib/chats-context';
import { usePresence } from '../lib/presence-context';
import { useChatMessages, type UiMessage } from '../hooks/useChats';
import { useVoiceRecorder } from '../hooks/useVoiceRecorder';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { ForwardDialog } from '../components/ForwardDialog';
import { GroupInfoDialog } from '../components/GroupInfoDialog';
import { MessageContent } from '../components/MessageContent';
import { RecordingBar } from '../components/RecordingBar';
import { RoomInfoDialog } from '../components/RoomInfoDialog';
import { StickerPicker } from '../components/StickerPicker';
import { attachmentUrl } from '../lib/api';
import { toInitials } from '../lib/format';
import { findSticker, stickerImageUrl, type StickerDef } from '../lib/stickers';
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
  const { activeRoom, reload: reloadChats, setActiveRoom, focusMessageId, clearFocusMessage } = useChats();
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
  const [deleteScope, setDeleteScope] = useState<'all' | 'me'>('all');
  const [roomInfoOpen, setRoomInfoOpen] = useState(false);
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [replyTo, setReplyTo] = useState<UiMessage | null>(null);
  const [editing, setEditing] = useState<UiMessage | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [groupOpen, setGroupOpen] = useState(false);
  const [forwardIds, setForwardIds] = useState<string[]>([]);
  const [attachment, setAttachment] = useState<Attachment | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadPercent, setUploadPercent] = useState(0);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [stickerPickerOpen, setStickerPickerOpen] = useState(false);
  const [pendingSticker, setPendingSticker] = useState<string | null>(null);
  const [lightbox, setLightbox] = useState<{ url: string; name: string } | null>(null);
  const [highlightId, setHighlightId] = useState<string | null>(null);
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
  const voice = useVoiceRecorder({
    onRecorded: (file, durationMs) => {
      void sendVoice(file, durationMs);
    },
    onError: (message) => setUploadError(message),
  });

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

  // Смена чата сбрасывает контекст ответа/редактирования, выбор и черновик.
  useEffect(() => {
    setReplyTo(null);
    setEditing(null);
    setText('');
    setAttachment(null);
    setPendingSticker(null);
    setStickerPickerOpen(false);
    setUploadError(null);
    setTypingUsers([]);
    setSelectionMode(false);
    setSelectedIds(new Set());
  }, [activeRoom?.id]);

  // Ушли из чата во время записи — микрофон и таймер должны выключиться.
  useEffect(() => {
    return () => {
      voice.cancel();
    };
  }, [activeRoom?.id, voice.cancel]);

  // Переход к сообщению из поиска: догружаем историю, пока оно не появится,
  // прокручиваем к нему и подсвечиваем на пару секунд.
  useEffect(() => {
    if (!focusMessageId || loading) return;
    const el = listRef.current;
    if (!el) return;
    const target = messages.find((m) => m.id === focusMessageId);
    if (!target) {
      if (hasMore && !loadingOlder) {
        void loadOlder();
      } else if (!hasMore) {
        clearFocusMessage();
      }
      return;
    }
    const timer = window.setTimeout(() => {
      const node = el.querySelector<HTMLElement>(
        `[data-message-id="${focusMessageId}"]`,
      );
      if (node) {
        node.scrollIntoView({ block: 'center', behavior: 'smooth' });
        setHighlightId(focusMessageId);
        window.setTimeout(() => setHighlightId(null), 2800);
      }
      clearFocusMessage();
    }, 80);
    return () => window.clearTimeout(timer);
  }, [
    focusMessageId,
    messages,
    loading,
    hasMore,
    loadingOlder,
    loadOlder,
    clearFocusMessage,
  ]);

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
    if (!trimmed && !attachment && !pendingSticker) return;
    if (editing) {
      void edit(editing.id, trimmed);
      setEditing(null);
    } else {
      send(trimmed, replyTo, attachment, pendingSticker);
      setReplyTo(null);
      setAttachment(null);
      setPendingSticker(null);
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
    setPendingSticker(null);
    setStickerPickerOpen(false);
    setEditing(m);
    setText(m.text);
  }

  function pickSticker(sticker: StickerDef) {
    setStickerPickerOpen(false);
    // Одно сообщение = либо вложение, либо стикер, как и в мобильном клиенте.
    setAttachment(null);
    setPendingSticker(sticker.id);
  }

  async function onPickFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setUploading(true);
    setUploadPercent(0);
    setUploadError(null);
    try {
      const uploaded = await uploadAttachment(file, {
        onProgress: setUploadPercent,
      });
      setPendingSticker(null);
      setAttachment(uploaded);
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : 'Не удалось загрузить файл',
      );
    } finally {
      setUploading(false);
      setUploadPercent(0);
    }
  }

  /** Останавливает запись, загружает голосовое и сразу отправляет его. */
  async function sendVoice(file: File, durationMs: number) {
    setUploading(true);
    setUploadPercent(0);
    setUploadError(null);
    try {
      const uploaded = await uploadAttachment(file, {
        kind: 'voice',
        durationMs,
        onProgress: setUploadPercent,
      });
      send('', replyTo, uploaded);
      setReplyTo(null);
      setAttachment(null);
      setPendingSticker(null);
      scrollToBottom();
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : 'Не удалось отправить голосовое',
      );
    } finally {
      setUploading(false);
      setUploadPercent(0);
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
      await remove(pendingDelete.id, deleteScope);
      setPendingDelete(null);
    } finally {
      setDeleting(false);
    }
  }

  function requestDelete(m: UiMessage, scope: 'all' | 'me') {
    setDeleteScope(scope);
    setPendingDelete(m);
  }

  /** Копирует текст сообщения в буфер обмена (с запасным способом для http). */
  async function copyText(text: string) {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        return;
      }
    } catch {
      // Ниже — запасной вариант через скрытую textarea.
    }
    const area = document.createElement('textarea');
    area.value = text;
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    try {
      document.execCommand('copy');
    } finally {
      document.body.removeChild(area);
    }
  }

  function toggleSelect(m: UiMessage) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(m.id)) next.delete(m.id);
      else next.add(m.id);
      return next;
    });
  }

  function exitSelection() {
    setSelectionMode(false);
    setSelectedIds(new Set());
  }

  /** Переход к сообщению в текущем чате (из цитаты или галереи). */
  function jumpToMessage(id: string) {
    setActiveRoom(activeRoom, id);
  }

  async function copySelected() {
    const text = messages
      .filter((m) => selectedIds.has(m.id))
      .map((m) => m.text)
      .filter(Boolean)
      .join('\n\n');
    if (text) await copyText(text);
  }

  async function deleteSelectedForMe() {
    const ids = [...selectedIds];
    for (const id of ids) {
      await remove(id, 'me');
    }
    exitSelection();
  }

  function forwardSelected() {
    if (selectedIds.size === 0) return;
    const order = new Map(messages.map((m, i) => [m.id, i]));
    setForwardIds(
      [...selectedIds].sort((a, b) => (order.get(a) ?? 0) - (order.get(b) ?? 0)),
    );
  }

  return (
    <div className="chat-open">
      <div className="chat-header">
        <div className="chat-header-avatar">
          {activeRoom.peer?.avatarUrl ? (
            <img
              src={attachmentUrl(activeRoom.peer.avatarUrl)}
              alt=""
              className="avatar-img"
            />
          ) : (
            toInitials(label)
          )}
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
        <div className="chat-header-actions">
          {activeRoom.pinned ? (
            <span className="chat-header-flag" title="Чат закреплён">
              <i className="fas fa-thumbtack" />
            </span>
          ) : null}
          {activeRoom.muted ? (
            <span className="chat-header-flag" title="Уведомления отключены">
              <i className="fas fa-bell-slash" />
            </span>
          ) : null}
          <button
            type="button"
            title={selectionMode ? 'Отменить выбор' : 'Выбрать сообщения'}
            aria-label={selectionMode ? 'Отменить выбор' : 'Выбрать сообщения'}
            className={selectionMode ? 'active' : undefined}
            disabled={selectionMode && selectedIds.size === 0}
            onClick={() => {
              if (selectionMode) exitSelection();
              else setSelectionMode(true);
            }}
          >
            <i className={selectionMode ? 'fas fa-times' : 'fas fa-check-square'} />
          </button>
          <button
            type="button"
            title="Информация о чате"
            aria-label="Информация о чате"
            onClick={() => setRoomInfoOpen(true)}
          >
            <i className="fas fa-circle-info" />
          </button>
          {isGroup ? (
            <button
              type="button"
              title="Участники группы"
              aria-label="Участники группы"
              onClick={() => setGroupOpen(true)}
            >
              <i className="fas fa-users" />
            </button>
          ) : null}
        </div>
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
                  data-message-id={m.id}
                  className={`message ${mine ? 'sent' : 'received'} ${
                    m.failed ? 'failed' : ''
                  } ${highlightId === m.id ? 'search-target' : ''} ${
                    m.stickerId && !m.text && !m.attachment ? 'sticker-only' : ''
                  } ${
                    selectionMode ? 'selectable' : ''
                  } ${selectedIds.has(m.id) ? 'selected' : ''}`}
                  onClick={
                    selectionMode && !m.pending && !m.failed
                      ? () => toggleSelect(m)
                      : undefined
                  }
                  onContextMenu={
                    mine && !m.pending && !m.failed && !selectionMode
                      ? (e) => {
                          e.preventDefault();
                          requestDelete(m, 'all');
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
                    onDelete={(msg) => requestDelete(msg, 'all')}
                    onDeleteForMe={(msg) => requestDelete(msg, 'me')}
                    onToggleReaction={(msg, emoji) =>
                      void toggleReaction(msg.id, emoji)
                    }
                    onForward={(msg) => setForwardIds([msg.id])}
                    onRetry={retry}
                    onOpenImage={(url, name) => setLightbox({ url, name })}
                    onJumpToMessage={jumpToMessage}
                    onCopy={(msg) => void copyText(msg.text)}
                    selectionMode={selectionMode}
                    selected={selectedIds.has(m.id)}
                    onToggleSelect={toggleSelect}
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

      {selectionMode ? (
        <div className="selection-bar">
          <span className="selection-bar-count">
            Выбрано: {selectedIds.size}
          </span>
          <div className="selection-bar-actions">
            <button
              type="button"
              className="selection-btn"
              disabled={selectedIds.size === 0}
              onClick={() => void copySelected()}
            >
              <i className="far fa-copy" /> Копировать
            </button>
            <button
              type="button"
              className="selection-btn"
              disabled={selectedIds.size === 0}
              onClick={forwardSelected}
            >
              <i className="fas fa-share" /> Переслать
            </button>
            <button
              type="button"
              className="selection-btn danger"
              disabled={selectedIds.size === 0}
              onClick={() => void deleteSelectedForMe()}
            >
              <i className="fas fa-eye-slash" /> Удалить у себя
            </button>
            <button
              type="button"
              className="selection-btn"
              onClick={exitSelection}
            >
              Отмена
            </button>
          </div>
        </div>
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
              {editing ? editing.text : replyTo ? messagePreviewText(replyTo) : ''}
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

      {attachment || pendingSticker || uploading || uploadError ? (
        <div className="composer-attachment">
          {uploading ? (
            <span className="composer-attachment-uploading">
              <i className="fas fa-spinner fa-spin" /> Загрузка вложения…
              {uploadPercent > 0 ? ` ${uploadPercent}%` : ''}
            </span>
          ) : null}
          {attachment ? (
            <>
              <i className="fas fa-paperclip" />
              <span className="composer-attachment-name">{attachment.name}</span>
              <span className="composer-attachment-size">
                {attachment.kind === 'voice'
                  ? 'голосовое'
                  : formatSize(attachment.size)}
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
          {pendingSticker ? (
            <span className="composer-sticker">
              {stickerImageUrl(pendingSticker) ? (
                <img
                  src={stickerImageUrl(pendingSticker)}
                  alt=""
                  className="composer-sticker-thumb"
                />
              ) : null}
              <span className="composer-attachment-name">
                Стикер: {findSticker(pendingSticker)?.name ?? pendingSticker}
              </span>
              <button
                type="button"
                className="composer-attachment-remove"
                aria-label="Убрать стикер"
                title="Убрать стикер"
                onClick={() => setPendingSticker(null)}
              >
                <i className="fas fa-times" />
              </button>
            </span>
          ) : null}
          {uploadError ? (
            <span className="composer-attachment-error">{uploadError}</span>
          ) : null}
        </div>
      ) : null}

      {voice.recording ? (
        <RecordingBar
          elapsedMs={voice.elapsedMs}
          variant="desktop"
          onCancel={voice.cancel}
          onSend={voice.stop}
        />
      ) : (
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
        <button
          type="button"
          className={`attach-btn sticker-btn${stickerPickerOpen ? ' active' : ''}`}
          title="Стикеры"
          aria-label="Стикеры"
          disabled={!!editing}
          onClick={() => setStickerPickerOpen((v) => !v)}
        >
          <i className="far fa-smile" />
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
          type="button"
          className="attach-btn mic-btn"
          title="Записать голосовое"
          aria-label="Записать голосовое"
          disabled={uploading || !!editing}
          onClick={() => void voice.start()}
        >
          <i className="fas fa-microphone" />
        </button>
        <button
          type="submit"
          className="send-btn"
          disabled={(!trimmed && !attachment && !pendingSticker) || uploading}
        >
          <i className="fas fa-paper-plane" />
          <span>Отправить</span>
        </button>
      </form>
      )}

      {stickerPickerOpen ? (
        <StickerPicker
          variant="desktop"
          onPick={pickSticker}
          onClose={() => setStickerPickerOpen(false)}
        />
      ) : null}

      <ForwardDialog
        open={forwardIds.length > 0}
        messageIds={forwardIds}
        currentRoomId={activeRoom.id}
        onClose={() => {
          setForwardIds([]);
          exitSelection();
        }}
        onForward={(id, toRoomId, caption) => forward(id, toRoomId, caption)}
      />

      <ConfirmDialog
        open={!!pendingDelete}
        title={
          deleteScope === 'me'
            ? 'Удалить сообщение у себя?'
            : 'Удалить сообщение?'
        }
        message={
          deleteScope === 'me'
            ? 'Сообщение исчезнет только у вас. Остальные участники его по-прежнему увидят.'
            : 'Сообщение будет удалено у всех участников чата.'
        }
        confirmLabel="Удалить"
        cancelLabel="Отмена"
        destructive
        loading={deleting}
        onConfirm={() => void confirmDelete()}
        onCancel={() => {
          if (!deleting) setPendingDelete(null);
        }}
      />

      <RoomInfoDialog
        open={roomInfoOpen}
        room={activeRoom}
        onClose={() => setRoomInfoOpen(false)}
        onChanged={() => void reloadChats(activeRoom.id)}
        onJumpToMessage={(id) => {
          setRoomInfoOpen(false);
          jumpToMessage(id);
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

      {lightbox ? (
        <div
          className="image-lightbox"
          role="dialog"
          aria-label={lightbox.name}
          onClick={() => setLightbox(null)}
        >
          <button
            type="button"
            className="image-lightbox-close"
            onClick={() => setLightbox(null)}
            aria-label="Закрыть"
          >
            ×
          </button>
          <img
            src={lightbox.url}
            alt={lightbox.name}
            className="image-lightbox-img"
            onClick={(e) => e.stopPropagation()}
          />
          <div className="image-lightbox-caption">{lightbox.name}</div>
        </div>
      ) : null}
    </div>
  );
}
