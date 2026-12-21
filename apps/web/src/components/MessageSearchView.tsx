import { FormEvent, useState, type ReactNode } from 'react';
import { Limits, RoomType, type Message, type Room } from '@messenger/shared';
import { apiRequest } from '../lib/api';
import { formatPreviewTime, toInitials } from '../lib/format';

type SearchFilter = 'all' | 'media' | 'files' | 'links';

const FILTERS: Array<[SearchFilter, string]> = [
  ['all', 'Все'],
  ['media', 'Медиа'],
  ['files', 'Файлы'],
  ['links', 'Ссылки'],
];

interface Props {
  rooms: Room[];
  variant: 'desktop' | 'mobile';
  /** Открыть найденный чат (и, если известно, конкретное сообщение) и закрыть поиск. */
  onOpenRoom: (room: Room, messageId?: string) => void;
  /** Закрыть режим поиска (возврат к списку чатов). */
  onClose: () => void;
}

function roomLabel(room: Room): string {
  if (room.type === RoomType.General) return room.name ?? 'general';
  if (room.type === RoomType.Group) return room.name ?? 'Группа';
  return room.peer?.username ?? 'Личка';
}

function messagePreview(message: Message): string {
  if (message.text) return message.text;
  const attachment = message.attachment;
  if (attachment) {
    if (attachment.mime.startsWith('image/')) return `🖼 ${attachment.name}`;
    if (attachment.mime.startsWith('video/')) return `🎬 ${attachment.name}`;
    if (attachment.kind === 'voice') return '🎤 Голосовое сообщение';
    return `📎 ${attachment.name}`;
  }
  if (message.stickerId) return 'Стикер';
  return 'Сообщение';
}

/** Подсвечивает вхождения запроса в тексте результата. */
function Highlight({ text, query }: { text: string; query: string }) {
  const q = query.trim();
  if (!q) return <>{text}</>;
  const lower = text.toLowerCase();
  const needle = q.toLowerCase();
  const parts: ReactNode[] = [];
  let from = 0;
  let index = lower.indexOf(needle);
  let key = 0;
  while (index !== -1) {
    if (index > from) parts.push(text.slice(from, index));
    parts.push(
      <mark key={key++} className="search-hit">
        {text.slice(index, index + needle.length)}
      </mark>,
    );
    from = index + needle.length;
    index = lower.indexOf(needle, from);
  }
  if (from < text.length) parts.push(text.slice(from));
  return <>{parts}</>;
}

/**
 * Поиск по сообщениям во всех чатах пользователя. Ищем по нажатию Enter,
 * без подсказок по мере ввода: сервер получает один запрос, а не каждый символ.
 */
export function MessageSearchView({ rooms, variant, onOpenRoom, onClose }: Props) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<SearchFilter>('all');
  const [results, setResults] = useState<Message[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const rowClass = variant === 'mobile' ? 'mobile-row' : 'list-row';
  const avatarClass = variant === 'mobile' ? 'mobile-avatar' : 'list-avatar';
  const bodyClass = variant === 'mobile' ? 'mobile-row-body' : 'list-info';

  async function runSearch(nextFilter: SearchFilter = filter) {
    const q = query.trim();
    if (nextFilter === 'all' && q.length < Limits.searchMessagesMin) {
      setError(`Введите минимум ${Limits.searchMessagesMin} символа`);
      setResults(null);
      return;
    }
    if (
      nextFilter !== 'all' &&
      q.length > 0 &&
      q.length < Limits.searchMessagesMin
    ) {
      setError(`Введите минимум ${Limits.searchMessagesMin} символа или очистите строку`);
      setResults(null);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        limit: String(Limits.searchMessagesLimit),
        filter: nextFilter,
      });
      if (q) params.set('q', q);
      const found = await apiRequest<Message[]>(
        `/messages/search?${params.toString()}`,
      );
      setResults(found);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось выполнить поиск');
      setResults(null);
    } finally {
      setLoading(false);
    }
  }

  function run(event: FormEvent) {
    event.preventDefault();
    void runSearch(filter);
  }

  function pickFilter(next: SearchFilter) {
    setFilter(next);
    if (next !== 'all' || query.trim().length >= Limits.searchMessagesMin) {
      void runSearch(next);
    } else {
      setResults(null);
      setError(null);
    }
  }

  function open(message: Message) {
    const room = rooms.find((r) => r.id === message.roomId);
    if (room) onOpenRoom(room, message.id);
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
              if (e.key === 'Enter') void runSearch(filter);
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
        <div className="search-filters" role="tablist" aria-label="Фильтр поиска">
          {FILTERS.map(([key, label]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={filter === key}
              className={`search-filter${filter === key ? ' active' : ''}`}
              onClick={() => pickFilter(key)}
            >
              {label}
            </button>
          ))}
          {variant === 'mobile' ? (
            <button
              type="button"
              className="search-filter search-filter-go"
              onClick={() => void runSearch(filter)}
            >
              Найти
            </button>
          ) : null}
        </div>
        {error ? <div className="banner error">{error}</div> : null}
        {loading ? (
          <div className="empty">Поиск…</div>
        ) : results === null ? (
          <div className="empty">
            {filter === 'all'
              ? 'Введите запрос и нажмите Enter, чтобы найти сообщения'
              : 'Нажмите Enter или выберите фильтр, чтобы найти вложения'}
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
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') open(m);
                }}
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
                    <Highlight text={messagePreview(m)} query={query} />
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
