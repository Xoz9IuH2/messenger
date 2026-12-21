import { useEffect, useRef, useState, type MouseEvent } from 'react';
import {
  ReactionEmoji,
  findSticker,
  type Attachment,
} from '@messenger/shared';
import type { UiMessage } from '../hooks/useChats';
import { attachmentUrl } from '../lib/api';
import { formatDuration, formatTime } from '../lib/format';
import { stickerImageUrl } from '../lib/stickers';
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
  /** Перейти к исходному сообщению цитаты. */
  onJumpToMessage?: (id: string) => void;
  /** Скопировать текст сообщения. */
  onCopy?: (m: UiMessage) => void;
  /** Скрыть сообщение только у себя. */
  onDeleteForMe?: (m: UiMessage) => void;
  /** Режим множественного выбора. */
  selectionMode?: boolean;
  selected?: boolean;
  onToggleSelect?: (m: UiMessage) => void;
}

/**
 * Содержимое «пузыря» сообщения: подпись автора, пересылка, цитата ответа,
 * вложение, стикер, текст, реакции и панель действий. Сам контейнер пузыря
 * рисует родитель — так десктопная и мобильная вёрстки используют один код.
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
  onOpenImage,
  onJumpToMessage,
  onCopy,
  onDeleteForMe,
  selectionMode,
  selected,
  onToggleSelect,
}: Props & { onOpenImage?: (url: string, name: string) => void }) {
  const [pickerOpen, setPickerOpen] = useState(false);
  const showActions = !m.pending && !m.failed;
  const timeClass = variant === 'mobile' ? 'mobile-msg-time' : 'msg-time';

  return (
    <>
      {selectionMode ? (
        <button
          type="button"
          className={`msg-select${selected ? ' selected' : ''}`}
          aria-label={selected ? 'Снять выбор' : 'Выбрать сообщение'}
          aria-pressed={!!selected}
          onClick={() => onToggleSelect?.(m)}
        >
          <i className={selected ? 'fas fa-check-circle' : 'far fa-circle'} />
        </button>
      ) : null}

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
        <ReplyQuote
          reply={m.replyTo}
          mine={mine}
          onJump={
            onJumpToMessage ? () => onJumpToMessage(m.replyTo!.id) : undefined
          }
        />
      ) : null}

      {m.attachment ? <MessageAttachment attachment={m.attachment} onOpenImage={onOpenImage} /> : null}

      {m.stickerId ? <StickerView stickerId={m.stickerId} /> : null}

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
                title={`${r.emoji} ${r.userIds.length}`}
                aria-label={`Реакция ${r.emoji}: ${r.userIds.length}`}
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
              <span
                className={`msg-status ${
                  m.readAt ? 'read' : m.deliveredAt ? 'delivered' : 'sent'
                }`}
                title={
                  m.readAt
                    ? 'Прочитано'
                    : m.deliveredAt
                      ? 'Доставлено'
                      : 'Отправлено'
                }
              >
                {m.readAt ? '✓✓' : m.deliveredAt ? '✓' : '○'}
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
                    role="menuitem"
                    aria-label={`Реакция ${emoji}`}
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
          {m.text ? (
            <button
              type="button"
              className="msg-action"
              title="Копировать текст"
              aria-label="Копировать текст"
              onClick={() => onCopy?.(m)}
            >
              <i className="far fa-copy" />
            </button>
          ) : null}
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
                title="Удалить у всех"
                aria-label="Удалить сообщение у всех"
                onClick={() => onDelete(m)}
              >
                <i className="fas fa-trash" />
              </button>
            </>
          ) : null}
          {onDeleteForMe ? (
            <button
              type="button"
              className="msg-action msg-delete"
              title="Удалить у себя"
              aria-label="Удалить сообщение у себя"
              onClick={() => onDeleteForMe(m)}
            >
              <i className="fas fa-eye-slash" />
            </button>
          ) : null}
        </div>
      ) : null}
    </>
  );
}

/**
 * Цитата ответа: для медиа/голосовых/стикеров показываем иконку и подпись,
 * а не просто текст. Клик по цитате переходит к исходному сообщению.
 */
function ReplyQuote({
  reply,
  mine,
  onJump,
}: {
  reply: NonNullable<UiMessage['replyTo']>;
  mine: boolean;
  onJump?: () => void;
}) {
  const mime = reply.attachmentMime ?? '';
  const kind = reply.attachmentKind ?? null;
  const isVoice = kind === 'voice';
  const isImage = mime.startsWith('image/');
  const isVideo = mime.startsWith('video/');
  const isAudio = mime.startsWith('audio/');

  let mediaIcon: string | null = null;
  if (isVoice) mediaIcon = 'fa-microphone';
  else if (isImage) mediaIcon = 'fa-image';
  else if (isVideo) mediaIcon = 'fa-video';
  else if (isAudio) mediaIcon = 'fa-music';

  const stickerUrl = reply.stickerId ? stickerImageUrl(reply.stickerId) : null;
  const caption = isVoice
    ? 'Голосовое сообщение'
    : isImage
      ? reply.attachmentName
        ? `Фото · ${reply.attachmentName}`
        : 'Фото'
      : isVideo
        ? reply.attachmentName
          ? `Видео · ${reply.attachmentName}`
          : 'Видео'
        : isAudio
          ? 'Аудио'
          : reply.stickerId
            ? 'Стикер'
            : reply.text || 'Сообщение';

  const body = (
    <>
      <span className="msg-reply-author">@{reply.authorUsername}</span>
      <span className="msg-reply-text msg-reply-media">
        {stickerUrl ? (
          <img src={stickerUrl} alt="" className="msg-reply-sticker" />
        ) : mediaIcon ? (
          <span className={`msg-reply-icon${isVoice ? ' voice' : ''}`}>
            <i className={`fas ${mediaIcon}`} />
          </span>
        ) : null}
        <span className="msg-reply-caption">{caption}</span>
      </span>
    </>
  );

  if (!onJump) {
    return <div className={`msg-reply${mine ? ' mine' : ''}`}>{body}</div>;
  }
  return (
    <button
      type="button"
      className={`msg-reply msg-reply-link${mine ? ' mine' : ''}`}
      title="Перейти к сообщению"
      onClick={onJump}
    >
      {body}
    </button>
  );
}

/** Стикер из общего набора; если ассета нет — аккуратная заглушка. */
function StickerView({ stickerId }: { stickerId: string }) {
  const definition = findSticker(stickerId);
  const url = stickerImageUrl(stickerId);
  const alt = definition?.name ?? 'Стикер';
  if (!url) {
    return (
      <div className="msg-sticker-fallback">
        <i className="far fa-sticky-note" /> {alt}
      </div>
    );
  }
  return (
    <img
      src={url}
      alt={alt}
      title={alt}
      className="msg-sticker"
      draggable={false}
    />
  );
}

/**
 * Вложение в сообщении:
 * - картинка — превью с открытием оригинала;
 * - видео — встроенный плеер;
 * - голосовое/аудио — плеер с полосой прогресса;
 * - остальное — карточка файла для скачивания.
 */
function MessageAttachment({ attachment, onOpenImage }: { attachment: Attachment; onOpenImage?: (url: string, name: string) => void }) {
  const href = attachmentUrl(attachment.url);
  const mime = attachment.mime ?? '';

  if (attachment.kind === 'voice') {
    return <AudioAttachment attachment={attachment} href={href} variant="voice" />;
  }

  if (mime.startsWith('image/')) {
    return (
      <button
        type="button"
        className="msg-image-link"
        title={attachment.name}
        onClick={() => onOpenImage ? onOpenImage(href, attachment.name) : window.open(href, '_blank', 'noopener,noreferrer')}
        style={{ background: 'transparent', border: 0, padding: 0, margin: 0, cursor: 'zoom-in' }}
      >
        <img
          src={href}
          alt={attachment.name}
          className="msg-image"
          loading="lazy"
          width={attachment.width ?? undefined}
          height={attachment.height ?? undefined}
        />
      </button>
    );
  }

  if (mime.startsWith('video/')) {
    return <VideoAttachment attachment={attachment} href={href} />;
  }

  if (mime.startsWith('audio/') || mime === 'application/ogg') {
    return <AudioAttachment attachment={attachment} href={href} variant="audio" />;
  }

  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      download={attachment.name}
      className="msg-file"
    >
      <i className={`fas ${fileIcon(mime)}`} />
      <span className="msg-file-info">
        <span className="msg-file-name">{attachment.name}</span>
        <span className="msg-file-size">{formatSize(attachment.size)}</span>
      </span>
    </a>
  );
}

function fileIcon(mime: string): string {
  if (mime.includes('pdf')) return 'fa-file-pdf';
  if (mime.startsWith('image/')) return 'fa-file-image';
  if (mime.startsWith('video/')) return 'fa-file-video';
  if (mime.startsWith('audio/')) return 'fa-file-audio';
  if (
    mime.includes('zip') ||
    mime.includes('rar') ||
    mime.includes('7z') ||
    mime.includes('tar') ||
    mime.includes('gzip')
  ) {
    return 'fa-file-archive';
  }
  if (mime.includes('word') || mime === 'application/msword' || mime.includes('rtf')) {
    return 'fa-file-word';
  }
  if (mime.includes('sheet') || mime.includes('excel')) return 'fa-file-excel';
  if (mime.includes('presentation') || mime.includes('powerpoint')) {
    return 'fa-file-powerpoint';
  }
  if (mime.startsWith('text/') || mime.includes('json')) return 'fa-file-lines';
  return 'fa-file';
}

let activeAudio: HTMLAudioElement | null = null;
function pauseOtherAudio(current: HTMLAudioElement) {
  if (activeAudio && activeAudio !== current) {
    try { activeAudio.pause(); } catch { /* ignore */ }
  }
  activeAudio = current;
}
function clearActiveAudio(current: HTMLAudioElement) {
  if (activeAudio === current) activeAudio = null;
}

/** Плеер голосовых и музыкальных вложений (нативный <audio> + свой UI). */
/**
 * Видео с постером-превью: до первого кадра показываем заглушку с иконкой
 * воспроизведения и держим пропорции из метаданных, чтобы лента не прыгала.
 * `#t=0.1` заставляет браузер отрисовать кадр рядом с началом.
 */
function VideoAttachment({ attachment, href }: { attachment: Attachment; href: string }) {
  const [playing, setPlaying] = useState(false);
  const [ready, setReady] = useState(false);
  const ratio =
    attachment.width && attachment.height && attachment.width > 0 && attachment.height > 0
      ? `${attachment.width} / ${attachment.height}`
      : '16 / 9';

  return (
    <div
      className={`msg-video-wrap${ready ? ' is-ready' : ''}`}
      style={{ aspectRatio: ratio }}
    >
      <video
        src={`${href}#t=0.1`}
        controls
        preload="metadata"
        playsInline
        className="msg-video"
        title={attachment.name}
        onLoadedData={() => setReady(true)}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => setPlaying(false)}
      />
      <div
        className={`msg-video-poster${playing ? ' is-playing' : ''}${ready ? ' is-ready' : ''}`}
        aria-hidden="true"
      >
        <span className="msg-video-play">
          <i className="fas fa-play" />
        </span>
        <span className="msg-video-meta">
          <i className="fas fa-video" /> {attachment.name}
        </span>
      </div>
    </div>
  );
}

function AudioAttachment({
  attachment,
  href,
  variant,
}: {
  attachment: Attachment;
  href: string;
  variant: 'voice' | 'audio';
}) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [currentMs, setCurrentMs] = useState(0);
  const [metaDurationMs, setMetaDurationMs] = useState(0);
  const durationMs =
    attachment.durationMs && attachment.durationMs > 0
      ? attachment.durationMs
      : metaDurationMs;
  const progress =
    durationMs > 0 ? Math.min(100, (currentMs / durationMs) * 100) : 0;
  const label =
    variant === 'voice'
      ? 'Голосовое сообщение'
      : attachment.name || 'Аудиофайл';

  // Останавливаем воспроизведение при уходе из чата/размонтировании.
  useEffect(() => {
    return () => {
      const audio = audioRef.current;
      if (!audio) return;
      try { audio.pause(); } catch { /* ignore */ }
      clearActiveAudio(audio);
    };
  }, []);

  const toggle = () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (audio.paused) {
      pauseOtherAudio(audio);
      void audio.play().catch(() => {
        setPlaying(false);
      });
    } else {
      audio.pause();
    }
  };

  const seek = (event: MouseEvent<HTMLDivElement>) => {
    const audio = audioRef.current;
    if (!audio || durationMs <= 0) return;
    const rect = event.currentTarget.getBoundingClientRect();
    if (rect.width <= 0) return;
    const ratio = Math.max(
      0,
      Math.min(1, (event.clientX - rect.left) / rect.width),
    );
    const targetSeconds = (ratio * durationMs) / 1000;
    const limit =
      Number.isFinite(audio.duration) && audio.duration > 0
        ? audio.duration
        : targetSeconds;
    try {
      audio.currentTime = Math.min(targetSeconds, limit);
      setCurrentMs(audio.currentTime * 1000);
    } catch {
      // Метрики ещё не загрузились — ничего страшного, попробуют ещё раз.
    }
  };

  return (
    <div className={`msg-audio ${variant}`}>
      <button
        type="button"
        className="msg-audio-play"
        onClick={toggle}
        aria-label={playing ? 'Пауза' : 'Воспроизвести'}
        title={playing ? 'Пауза' : 'Воспроизвести'}
      >
        <i
          className={`fas ${
            playing ? 'fa-pause' : variant === 'voice' ? 'fa-microphone' : 'fa-music'
          }`}
        />
      </button>
      <div className="msg-audio-main">
        <div className="msg-audio-top">
          <span className="msg-audio-name">{label}</span>
          {variant === 'audio' ? (
            <span className="msg-audio-size">{formatSize(attachment.size)}</span>
          ) : null}
        </div>
        <div
          className="msg-audio-track"
          onClick={seek}
          role="slider"
          aria-label="Позиция воспроизведения"
          aria-valuemin={0}
          aria-valuemax={Math.max(0, Math.round(durationMs / 1000))}
          aria-valuenow={Math.max(0, Math.round(currentMs / 1000))}
        >
          <span className="msg-audio-fill" style={{ width: `${progress}%` }} />
        </div>
        <span className="msg-audio-time">
          {formatDuration(currentMs > 0 || playing ? currentMs : durationMs)}
          {durationMs > 0 && (currentMs > 0 || playing)
            ? ` / ${formatDuration(durationMs)}`
            : ''}
        </span>
      </div>
      <audio
        ref={audioRef}
        src={href}
        preload="metadata"
        onPlay={() => {
          const audio = audioRef.current;
          if (audio) pauseOtherAudio(audio);
          setPlaying(true);
        }}
        onPause={() => {
          setPlaying(false);
          const audio = audioRef.current;
          if (audio) clearActiveAudio(audio);
        }}
        onEnded={() => {
          setPlaying(false);
          setCurrentMs(0);
          const audio = audioRef.current;
          if (audio) {
            clearActiveAudio(audio);
            try {
              audio.currentTime = 0;
            } catch {
              // Игнорируем: элемент мог размонтироваться.
            }
          }
        }}
        onTimeUpdate={() => {
          const audio = audioRef.current;
          if (audio) setCurrentMs(audio.currentTime * 1000);
        }}
        onLoadedMetadata={() => {
          const audio = audioRef.current;
          if (audio && Number.isFinite(audio.duration) && audio.duration !== Infinity) {
            setMetaDurationMs(audio.duration * 1000);
          }
        }}
      />
    </div>
  );
}

