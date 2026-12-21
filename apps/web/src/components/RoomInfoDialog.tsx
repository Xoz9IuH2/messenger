import { useEffect, useState } from 'react';
import { RoomType, type Message, type Room } from '@messenger/shared';
import { apiRequest, attachmentUrl } from '../lib/api';
import { formatPreviewTime, toInitials } from '../lib/format';
import { formatSize } from '../lib/upload';

type Tab = 'about' | 'media' | 'files' | 'links';

const TABS: Array<[Tab, string]> = [
  ['about', 'О чате'],
  ['media', 'Медиа'],
  ['files', 'Файлы'],
  ['links', 'Ссылки'],
];

interface Props {
  open: boolean;
  room: Room;
  onClose: () => void;
  /** Настройки чата изменились — перечитать список чатов. */
  onChanged: () => void;
  /** Перейти к сообщению в ленте (для ссылок). */
  onJumpToMessage?: (messageId: string) => void;
}

function roomLabel(room: Room): string {
  if (room.type === RoomType.General) return room.name ?? 'general';
  if (room.type === RoomType.Group) return room.name ?? 'Группа';
  return room.peer?.username ?? 'Личка';
}

/**
 * Информация о чате: настройки (закрепление, уведомления) и вкладки-галерея
 * с медиа, файлами и ссылками из истории этого чата.
 */
export function RoomInfoDialog({
  open,
  room,
  onClose,
  onChanged,
  onJumpToMessage,
}: Props) {
  const [tab, setTab] = useState<Tab>('about');
  const [items, setItems] = useState<Message[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [pinned, setPinned] = useState(!!room.pinned);
  const [muted, setMuted] = useState(!!room.muted);
  const [lightbox, setLightbox] = useState<{ url: string; name: string } | null>(null);

  useEffect(() => {
    setPinned(!!room.pinned);
    setMuted(!!room.muted);
  }, [room.pinned, room.muted]);

  useEffect(() => {
    if (open) {
      setTab('about');
      setItems(null);
      setError(null);
    }
  }, [open, room.id]);

  if (!open) return null;

  const label = roomLabel(room);
  const avatar = room.peer?.avatarUrl ? attachmentUrl(room.peer.avatarUrl) : null;

  async function pickTab(next: Tab) {
    setTab(next);
    setError(null);
    if (next === 'about') {
      setItems(null);
      return;
    }
    setLoading(true);
    try {
      const found = await apiRequest<Message[]>(
        `/rooms/${room.id}/messages/gallery?filter=${next}&limit=100`,
      );
      setItems(found);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось загрузить галерею');
      setItems(null);
    } finally {
      setLoading(false);
    }
  }

  async function updateSettings(patch: { pinned?: boolean; muted?: boolean }) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await apiRequest<Room>(`/rooms/${room.id}/settings`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      if (typeof patch.pinned === 'boolean') setPinned(patch.pinned);
      if (typeof patch.muted === 'boolean') setMuted(patch.muted);
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось сохранить настройки');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-card room-info-card"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-label={`Информация о чате ${label}`}
      >
        <div className="room-info-head">
          <div className="room-info-avatar">
            {avatar ? <img src={avatar} alt="" className="avatar-img" /> : toInitials(label)}
          </div>
          <div className="room-info-title">
            <h3>{label}</h3>
            <p>
              {room.type === RoomType.Private
                ? 'личный чат'
                : room.type === RoomType.Group
                  ? 'групповой чат'
                  : 'общий чат'}
            </p>
          </div>
          <button
            type="button"
            className="room-info-close"
            aria-label="Закрыть"
            onClick={onClose}
          >
            <i className="fas fa-times" />
          </button>
        </div>

        <div className="room-info-tabs" role="tablist">
          {TABS.map(([key, text]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={tab === key}
              className={`room-info-tab${tab === key ? ' active' : ''}`}
              onClick={() => void pickTab(key)}
            >
              {text}
            </button>
          ))}
        </div>

        <div className="room-info-body">
          {error ? <div className="banner error">{error}</div> : null}

          {tab === 'about' ? (
            <div className="room-info-settings">
              <button
                type="button"
                className={`room-info-setting${pinned ? ' active' : ''}`}
                disabled={busy}
                onClick={() => void updateSettings({ pinned: !pinned })}
              >
                <i className={`fas fa-thumbtack`} />
                <span>{pinned ? 'Открепить чат' : 'Закрепить чат'}</span>
                <span className="room-info-switch">{pinned ? 'вкл' : 'выкл'}</span>
              </button>
              <button
                type="button"
                className={`room-info-setting${muted ? ' active' : ''}`}
                disabled={busy}
                onClick={() => void updateSettings({ muted: !muted })}
              >
                <i className={`fas ${muted ? 'fa-bell-slash' : 'fa-bell'}`} />
                <span>
                  {muted ? 'Включить уведомления' : 'Отключить уведомления'}
                </span>
                <span className="room-info-switch">{muted ? 'выкл' : 'вкл'}</span>
              </button>
              <p className="room-info-hint">
                Закреплённые чаты показываются сверху. В чатах с отключёнными
                уведомлениями не приходят push-уведомления.
              </p>
            </div>
          ) : null}

          {tab === 'media' ? (
            loading ? (
              <div className="empty">Загрузка…</div>
            ) : !items || items.length === 0 ? (
              <div className="empty">Пока нет фото и видео</div>
            ) : (
              <div className="gallery-grid">
                {items.map((m) => {
                  const a = m.attachment;
                  if (!a) return null;
                  const href = attachmentUrl(a.url);
                  const isVideo = a.mime.startsWith('video/');
                  return (
                    <button
                      key={m.id}
                      type="button"
                      className="gallery-tile"
                      title={a.name}
                      onClick={() => {
                        if (isVideo) {
                          window.open(href, '_blank', 'noopener,noreferrer');
                        } else {
                          setLightbox({ url: href, name: a.name });
                        }
                      }}
                    >
                      {isVideo ? (
                        <>
                          <video
                            src={`${href}#t=0.1`}
                            preload="metadata"
                            muted
                            playsInline
                            className="gallery-thumb"
                          />
                          <span className="gallery-play">
                            <i className="fas fa-play" />
                          </span>
                        </>
                      ) : (
                        <img
                          src={href}
                          alt={a.name}
                          loading="lazy"
                          className="gallery-thumb"
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            )
          ) : null}

          {tab === 'files' ? (
            loading ? (
              <div className="empty">Загрузка…</div>
            ) : !items || items.length === 0 ? (
              <div className="empty">Пока нет файлов</div>
            ) : (
              <div className="gallery-list">
                {items.map((m) => {
                  const a = m.attachment;
                  if (!a) return null;
                  return (
                    <a
                      key={m.id}
                      className="gallery-row"
                      href={attachmentUrl(a.url)}
                      target="_blank"
                      rel="noreferrer"
                      download={a.name}
                    >
                      <i className="fas fa-file" />
                      <span className="gallery-row-main">
                        <span className="gallery-row-name">{a.name}</span>
                        <span className="gallery-row-meta">
                          {formatSize(a.size)} · {formatPreviewTime(m.createdAt)} · @
                          {m.authorUsername}
                        </span>
                      </span>
                    </a>
                  );
                })}
              </div>
            )
          ) : null}

          {tab === 'links' ? (
            loading ? (
              <div className="empty">Загрузка…</div>
            ) : !items || items.length === 0 ? (
              <div className="empty">Пока нет ссылок</div>
            ) : (
              <div className="gallery-list">
                {items.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    className="gallery-row gallery-row-link"
                    onClick={() => {
                      onClose();
                      onJumpToMessage?.(m.id);
                    }}
                  >
                    <i className="fas fa-link" />
                    <span className="gallery-row-main">
                      <span className="gallery-row-name">{m.text}</span>
                      <span className="gallery-row-meta">
                        {formatPreviewTime(m.createdAt)} · @{m.authorUsername}
                      </span>
                    </span>
                  </button>
                ))}
              </div>
            )
          ) : null}
        </div>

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
    </div>
  );
}
