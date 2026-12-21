import { ChangeEvent, FormEvent, useEffect, useRef, useState } from 'react';
import {
  Limits,
  RoomType,
  messagePreviewText,
  type Attachment,
  type Room,
} from '@messenger/shared';
import { useAuth } from '../../lib/auth-context';
import { useChats } from '../../lib/chats-context';
import { usePresence } from '../../lib/presence-context';
import { useChatMessages, type UiMessage } from '../../hooks/useChats';
import { useVoiceRecorder } from '../../hooks/useVoiceRecorder';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { ForwardDialog } from '../../components/ForwardDialog';
import { GroupInfoDialog } from '../../components/GroupInfoDialog';
import { MessageContent } from '../../components/MessageContent';
import { RecordingBar } from '../../components/RecordingBar';
import { RoomInfoDialog } from '../../components/RoomInfoDialog';
import { StickerPicker } from '../../components/StickerPicker';
import { attachmentUrl } from '../../lib/api';
import { toInitials } from '../../lib/format';
import { findSticker, stickerImageUrl, type StickerDef } from '../../lib/stickers';
import { uploadAttachment, formatSize } from '../../lib/upload';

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
    toggleReaction,
    forward,
    reload,
  } = useChatMessages(room.id);
  const [text, setText] = useState('');
  const [pendingDelete, setPendingDelete] = useState<UiMessage | null>(null);
  const [deleteScope, setDeleteScope] = useState<'all' | 'me'>('all');
  const [roomInfoOpen, setRoomInfoOpen] = useState(false);
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [replyTo, setReplyTo] = useState<UiMessage | null>(null);
  const [editing, setEditing] = useState<UiMessage | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [atBottom, setAtBottom] = useState(true);
  const [unread, setUnread] = useState(0);
  const [groupOpen, setGroupOpen] = useState(false);
  const [forwardIds, setForwardIds] = useState<string[]>([]);
  const [highlightId, setHighlightId] = useState<string | null>(null);
  const [attachment, setAttachment] = useState<Attachment | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadPercent, setUploadPercent] = useState(0);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [stickerPickerOpen, setStickerPickerOpen] = useState(false);
  const [pendingSticker, setPendingSticker] = useState<string | null>(null);
  const [lightbox, setLightbox] = useState<{ url: string; name: string } | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);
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
    setPendingSticker(null);
    setStickerPickerOpen(false);
    setUploadError(null);
    setSelectionMode(false);
    setSelectedIds(new Set());
  }, [room.id]);

  // Ушли из чата во время записи — микрофон и таймер должны выключиться.
  useEffect(() => {
    return () => {
      voice.cancel();
    };
  }, [room.id, voice.cancel]);

  function cancelContext() {
    setReplyTo(null);
    if (editing) setText('');
    setEditing(null);
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    const payload = text.trim();
    if (!payload && !attachment && !pendingSticker) return;
    if (editing) {
      void edit(editing.id, payload);
      setEditing(null);
    } else {
      send(payload, replyTo, attachment, pendingSticker);
      setReplyTo(null);
      setAttachment(null);
      setPendingSticker(null);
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

  /** Прокрутка к сообщению в текущем чате (цитата / ссылка из галереи). */
  function jumpToMessage(id: string) {
    const el = listRef.current;
    const node = el?.querySelector<HTMLElement>(`[data-message-id="${id}"]`);
    if (node) {
      node.scrollIntoView({ block: 'center', behavior: 'smooth' });
      setHighlightId(id);
      window.setTimeout(() => setHighlightId(null), 2800);
    }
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
            {room.peer?.avatarUrl ? (
              <img
                src={attachmentUrl(room.peer.avatarUrl)}
                alt=""
                className="avatar-img"
              />
            ) : (
              toInitials(label)
            )}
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
          {selectionMode ? (
            <button
              type="button"
              className="mobile-chat-manage"
              title="Отменить выбор"
              aria-label="Отменить выбор"
              onClick={exitSelection}
            >
              <i className="fas fa-times" />
            </button>
          ) : (
            <>
              <button
                type="button"
                className="mobile-chat-manage"
                title="Выбрать сообщения"
                aria-label="Выбрать сообщения"
                onClick={() => setSelectionMode(true)}
              >
                <i className="fas fa-check-square" />
              </button>
              <button
                type="button"
                className="mobile-chat-manage"
                title="Информация о чате"
                aria-label="Информация о чате"
                onClick={() => setRoomInfoOpen(true)}
              >
                <i className="fas fa-circle-info" />
              </button>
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
            </>
          )}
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
                    data-message-id={m.id}
                    className={`mobile-message ${mine ? 'sent' : 'received'} ${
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
                      variant="mobile"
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

        {selectionMode ? (
          <div className="selection-bar mobile">
            <span className="selection-bar-count">
              Выбрано: {selectedIds.size}
            </span>
            <div className="selection-bar-actions">
              <button
                type="button"
                className="selection-btn"
                disabled={selectedIds.size === 0}
                onClick={() => void copySelected()}
                aria-label="Копировать"
                title="Копировать"
              >
                <i className="far fa-copy" />
              </button>
              <button
                type="button"
                className="selection-btn"
                disabled={selectedIds.size === 0}
                onClick={forwardSelected}
                aria-label="Переслать"
                title="Переслать"
              >
                <i className="fas fa-share" />
              </button>
              <button
                type="button"
                className="selection-btn danger"
                disabled={selectedIds.size === 0}
                onClick={() => void deleteSelectedForMe()}
                aria-label="Удалить у себя"
                title="Удалить у себя"
              >
                <i className="fas fa-eye-slash" />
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
          <div className="composer-context mobile">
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
          <div className="composer-attachment mobile">
            {uploading ? (
              <span className="composer-attachment-uploading">
                <i className="fas fa-spinner fa-spin" /> Загрузка вложения…
                {uploadPercent > 0 ? ` ${uploadPercent}%` : ''}
              </span>
            ) : null}
            {attachment ? (
              <>
                <i className="fas fa-paperclip" />
                <span className="composer-attachment-name">
                  {attachment.name}
                </span>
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
            variant="mobile"
            onCancel={voice.cancel}
            onSend={voice.stop}
          />
        ) : (
          <form className="mobile-composer" onSubmit={submit}>
            <input
              ref={fileRef}
              type="file"
              className="file-input-hidden"
              onChange={(e) => void onPickFile(e)}
            />
            <button
              type="button"
              className="attach-btn mobile"
              title="Прикрепить файл"
              aria-label="Прикрепить файл"
              disabled={uploading || !!editing}
              onClick={() => fileRef.current?.click()}
            >
              <i className="fas fa-paperclip" />
            </button>
            <button
              type="button"
              className={`attach-btn mobile sticker-btn${
                stickerPickerOpen ? ' active' : ''
              }`}
              title="Стикеры"
              aria-label="Стикеры"
              disabled={!!editing}
              onClick={() => setStickerPickerOpen((v) => !v)}
            >
              <i className="far fa-smile" />
            </button>
            <input
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={editing ? 'Изменить сообщение...' : 'Сообщение...'}
              aria-label="Сообщение"
              maxLength={Limits.messageMax}
            />
            <button
              type="button"
              className="attach-btn mobile mic-btn"
              title="Записать голосовое"
              aria-label="Записать голосовое"
              disabled={uploading || !!editing}
              onClick={() => void voice.start()}
            >
              <i className="fas fa-microphone" />
            </button>
            <button
              type="submit"
              className="mobile-send"
              disabled={(!trimmed && !attachment && !pendingSticker) || uploading}
              aria-label="Отправить"
            >
              <i className="fas fa-paper-plane" />
            </button>
          </form>
        )}

        {stickerPickerOpen ? (
          <StickerPicker
            variant="mobile"
            onPick={pickSticker}
            onClose={() => setStickerPickerOpen(false)}
          />
        ) : null}
      </div>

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
        room={room}
        onClose={() => setRoomInfoOpen(false)}
        onChanged={() => void reloadChats(room.id)}
        onJumpToMessage={(id) => {
          setRoomInfoOpen(false);
          jumpToMessage(id);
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

      <ForwardDialog
        open={forwardIds.length > 0}
        messageIds={forwardIds}
        currentRoomId={room.id}
        onClose={() => {
          setForwardIds([]);
          exitSelection();
        }}
        onForward={(id, toRoomId, caption) => forward(id, toRoomId, caption)}
      />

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
