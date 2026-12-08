import { FormEvent, useState } from 'react';
import { Limits, RoomType, type Message, type Room } from '@messenger/shared';
import { apiRequest } from '../lib/api';
import { formatPreviewTime, toInitials } from '../lib/format';

interface Props {
  rooms: Room[];
  variant: 'desktop' | 'mobile';
  /** Открыть найденный чат и закрыть поиск. */
  onOpenRoom: (room: Room) => void;
  /** Закрыть режим поиска (возврат к списку чатов). */
  onClose: () => void;
}

function roomLabel(room: Room): string {
  if (room.type === RoomType.General) return room.name ?? 'general';
  if (room.type === RoomType.Group) return room.name ?? 'Группа';
  return room.peer?.username ?? 'Личка';
}

/**
 * Поиск по тексту сообщений во всех чатах пользователя. Ищем по нажатию Enter,
 * без подсказок по мере ввода: сервер получает один запрос, а не каждый символ.
 */
export function MessageSearchView({ rooms, variant, onOpenRoom, onClose }: Props) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Message[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const rowClass = variant === 'mobile' ? 'mobile-row' : 'list-row';
  const avatarClass = variant === 'mobile' ? 'mobile-avatar' : 'list-avatar';
  const bodyClass = variant === 'mobile' ? 'mobile-row-body' : 'list-info';

  async function run(event: FormEvent) {
    event.preventDefault();
    const q = query.trim();
    if (q.length < Limits.searchMessagesMin) {
      setError(`Введите минимум ${Limits.searchMessagesMin} символа`);
      setResults(null);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const found = await apiRequest<Message[]>(
        `/messages/search?q=${encodeURIComponent(q)}&limit=${
          Limits.searchMessagesLimit
        }`,
      );
      setResults(found);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось выполнить поиск');
      setResults(null);
    } finally {
      setLoading(false);
    }
  }

  function open(message: Message) {
    const room = rooms.find((r) => r.id === message.roomId);
    if (room) onOpenRoom(room);
  }

  return (
    <>
      {variant === 'mobile' ? (
        <div className="mobile-search">
          <i className="fas fa-search" />
          <input
            placeholder="Поиск по сообщениям..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void run(e as unknown as FormEvent);
            }}
          />
          <button
            type="button"
            className="search-close"
            aria-label="Закрыть поиск"
            title="Закрыть поиск"
            onClick={onClose}
          >
            <i className="fas fa-times" />
          </button>
        </div>
      ) : (
        <div className="content-header">
          <form className="search-input" onSubmit={run}>
            <i className="fas fa-search" />
            <input
              placeholder="Поиск по сообщениям..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <button
              type="button"
              className="search-close"
              aria-label="Закрыть поиск"
              title="Закрыть поиск"
              onClick={onClose}
            >
              <i className="fas fa-times" />
            </button>
          </form>
        </div>
      )}

      <div className={variant === 'mobile' ? 'mobile-content' : 'content-body'}>
        {error ? <div className="banner error">{error}</div> : null}
        {loading ? (
          <div className="empty">Поиск…</div>
        ) : results === null ? (
          <div className="empty">
            Введите запрос и нажмите Enter, чтобы найти сообщения
          </div>
        ) : results.length === 0 ? (
          <div className="empty">Ничего не найдено</div>
        ) : (
          results.map((m) => {
            const room = rooms.find((r) => r.id === m.roomId);
            const label = room ? roomLabel(room) : 'Чат';
            return (
              <div
                key={m.id}
                className={rowClass}
                role="button"
                tabIndex={0}
                onClick={() => open(m)}
              >
                <div className={avatarClass}>{toInitials(label)}</div>
                <div className={bodyClass}>
                  <div className="search-result-head">
                    <span className="name">{label}</span>
                    <span className="time">
                      {formatPreviewTime(m.createdAt)}
                    </span>
                  </div>
                  <p className="search-result-text">
                    <span className="search-result-author">
                      @{m.authorUsername}:
                    </span>{' '}
                    {m.text || '📎 вложение'}
                  </p>
                </div>
              </div>
            );
          })
        )}
      </div>
    </>
  );
}
