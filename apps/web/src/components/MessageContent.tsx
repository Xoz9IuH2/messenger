import { useState } from 'react';
import { ReactionEmoji, type Attachment } from '@messenger/shared';
import type { UiMessage } from '../hooks/useChats';
import { attachmentUrl } from '../lib/api';
import { formatTime } from '../lib/format';
import { formatSize } from '../lib/upload';

interface Props {
  message: UiMessage;
  /** Автор сообщения — я? Тогда доступны правка и удаление. */
  mine: boolean;
  /** id текущего пользователя — чтобы подсветить «мои» реакции. */
  myId: string;
  variant: 'desktop' | 'mobile';
  onReply: (m: UiMessage) => void;
  onEdit: (m: UiMessage) => void;
  onDelete: (m: UiMessage) => void;
  onToggleReaction: (m: UiMessage, emoji: string) => void;
  onForward: (m: UiMessage) => void;
  onRetry: (id: string) => void;
}

/**
 * Содержимое «пузыря» сообщения: подпись автора, пересылка, цитата ответа,
 * вложение, текст, реакции и панель действий. Сам контейнер пузыря рисует
 * родитель — так десктопная и мобильная вёрстки используют один код.
 */
export function MessageContent({
  message: m,
  mine,
  myId,
  variant,
  onReply,
  onEdit,
  onDelete,
  onToggleReaction,
  onForward,
  onRetry,
}: Props) {
  const [pickerOpen, setPickerOpen] = useState(false);
  const showActions = !m.pending && !m.failed;
  const timeClass = variant === 'mobile' ? 'mobile-msg-time' : 'msg-time';

  return (
    <>
      {!mine ? (
        <div className={variant === 'mobile' ? 'mobile-message-author' : 'msg-author'}>
          @{m.authorUsername}
        </div>
      ) : null}

      {m.forwardedFrom ? (
        <div className="msg-forward">
          <i className="fas fa-share" /> Переслано от @
          {m.forwardedFrom.authorUsername}
        </div>
      ) : null}

      {m.replyTo ? (
        <div className="msg-reply">
          <span className="msg-reply-author">@{m.replyTo.authorUsername}</span>
          <span className="msg-reply-text">{m.replyTo.text}</span>
        </div>
      ) : null}

      {m.attachment ? <MessageAttachment attachment={m.attachment} /> : null}

      {m.text ? <div className="msg-text">{m.text}</div> : null}

      {m.reactions.length > 0 ? (
        <div className="msg-reactions">
          {m.reactions.map((r) => {
            const active = r.userIds.includes(myId);
            return (
              <button
                key={r.emoji}
                type="button"
                className={`msg-reaction${active ? ' active' : ''}`}
                onClick={() => onToggleReaction(m, r.emoji)}
                title={`${r.userIds.length}`}
                aria-pressed={active}
              >
                <span>{r.emoji}</span>
                <span className="msg-reaction-count">{r.userIds.length}</span>
              </button>
            );
          })}
        </div>
      ) : null}

      <span className={timeClass}>
        {m.pending ? (
          <i className="fas fa-clock" title="Отправляется" />
        ) : m.failed ? (
          <>
            <i className="fas fa-exclamation-circle" />{' '}
            <button
              type="button"
              className="msg-retry"
              onClick={() => onRetry(m.id)}
            >
              Повторить
            </button>
          </>
        ) : (
          <>
            {formatTime(m.createdAt)}
            {m.editedAt ? <span className="msg-edited"> · изменено</span> : null}
            {mine ? (
              <span className={`msg-status ${m.readAt ? 'read' : m.deliveredAt ? 'delivered' : 'sent'}`} title={m.readAt ? 'Прочитано' : m.deliveredAt ? 'Доставлено' : 'Отправлено'}>
                {m.readAt || m.deliveredAt ? ' ✓✓' : ' ✓'}
              </span>
            ) : null}
          </>
        )}
      </span>

      {showActions ? (
        <div className="msg-actions">
          <div className="msg-reaction-wrap">
            <button
              type="button"
              className="msg-action"
              title="Реакция"
              aria-label="Реакция"
              onClick={() => setPickerOpen((v) => !v)}
            >
              <i className="far fa-smile" />
            </button>
            {pickerOpen ? (
              <div className="reaction-picker" role="menu">
                {ReactionEmoji.map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    className="reaction-picker-item"
                    onClick={() => {
                      onToggleReaction(m, emoji);
                      setPickerOpen(false);
                    }}
                  >
                    {emoji}
                  </button>
                ))}
              </div>
            ) : null}
          </div>
          <button
            type="button"
            className="msg-action"
            title="Ответить"
            aria-label="Ответить"
            onClick={() => onReply(m)}
          >
            <i className="fas fa-reply" />
          </button>
          <button
            type="button"
            className="msg-action"
            title="Переслать"
            aria-label="Переслать сообщение"
            onClick={() => onForward(m)}
          >
            <i className="fas fa-share" />
          </button>
          {mine ? (
            <>
              <button
                type="button"
                className="msg-action"
                title="Изменить"
                aria-label="Изменить сообщение"
                onClick={() => onEdit(m)}
              >
                <i className="fas fa-pen" />
              </button>
              <button
                type="button"
                className="msg-action msg-delete"
                title="Удалить сообщение"
                aria-label="Удалить сообщение"
                onClick={() => onDelete(m)}
              >
                <i className="fas fa-trash" />
              </button>
            </>
          ) : null}
        </div>
      ) : null}
    </>
  );
}

/** Вложение в сообщении: картинка показывается превью, остальное — файлом. */
function MessageAttachment({ attachment }: { attachment: Attachment }) {
  const href = attachmentUrl(attachment.url);
  if (attachment.mime.startsWith('image/')) {
    return (
      <a
        href={href}
        target="_blank"
        rel="noreferrer"
        className="msg-image-link"
      >
        <img src={href} alt={attachment.name} className="msg-image" />
      </a>
    );
  }
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      download={attachment.name}
      className="msg-file"
    >
      <i className="fas fa-paperclip" />
      <span className="msg-file-name">{attachment.name}</span>
      <span className="msg-file-size">{formatSize(attachment.size)}</span>
    </a>
  );
}
