import { useEffect, useMemo, useState } from 'react';
import { Icon } from '../components/Icon';
import { formatMembers, GROUPS, type GroupMessage } from '../data/groups';

const JOINED_KEY = 'aurora.hub.groups.joined.v1';
const MESSAGES_KEY = 'aurora.hub.groups.messages.v1';

function loadSet(key: string): Set<string> {
  try {
    const raw = localStorage.getItem(key);
    return new Set<string>(raw ? (JSON.parse(raw) as string[]) : []);
  } catch {
    return new Set();
  }
}

function loadMessages(): Record<string, GroupMessage[]> {
  try {
    const raw = localStorage.getItem(MESSAGES_KEY);
    return raw ? (JSON.parse(raw) as Record<string, GroupMessage[]>) : {};
  } catch {
    return {};
  }
}

function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString('ru-RU', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function GroupsPage() {
  const [joined, setJoined] = useState<Set<string>>(() => loadSet(JOINED_KEY));
  const [custom, setCustom] = useState<Record<string, GroupMessage[]>>(loadMessages);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draft, setDraft] = useState('');

  useEffect(() => {
    try {
      localStorage.setItem(JOINED_KEY, JSON.stringify([...joined]));
    } catch {
      /* ignore */
    }
  }, [joined]);

  useEffect(() => {
    try {
      localStorage.setItem(MESSAGES_KEY, JSON.stringify(custom));
    } catch {
      /* ignore */
    }
  }, [custom]);

  const selected = useMemo(
    () => GROUPS.find((group) => group.id === selectedId) ?? null,
    [selectedId],
  );

  const feed = selected
    ? [...selected.messages, ...(custom[selected.id] ?? [])]
    : [];

  const toggleJoin = (id: string) => {
    setJoined((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const send = () => {
    const text = draft.trim();
    if (!selected || !text) return;
    const message: GroupMessage = {
      id: `msg-${Date.now()}`,
      author: 'Вы',
      text,
      sentAt: new Date().toISOString(),
    };
    setCustom((prev) => ({
      ...prev,
      [selected.id]: [...(prev[selected.id] ?? []), message],
    }));
    setDraft('');
  };

  if (selected) {
    const isMember = joined.has(selected.id);
    return (
      <div className="page groups-page">
        <div className="page-head">
          <button type="button" className="icon-button" onClick={() => { setSelectedId(null); setDraft(''); }}>
            <Icon name="arrow-left" size={20} />
          </button>
          <div>
            <h2>{selected.name}</h2>
            <p className="muted">
              {formatMembers(selected.members + (isMember ? 1 : 0))} участников
            </p>
          </div>
          <button
            type="button"
            className={isMember ? 'secondary-button' : 'primary-button'}
            onClick={() => toggleJoin(selected.id)}
          >
            {isMember ? 'Вы в группе' : 'Вступить'}
          </button>
        </div>

        <div className="group-hero">
          <span className="group-hero-emoji" aria-hidden="true">{selected.emoji}</span>
          <p>{selected.description}</p>
          <div className="chips-row">
            {selected.topics.map((topic) => (
              <span className="chip" key={topic}>{topic}</span>
            ))}
          </div>
        </div>

        <div className="section-head">
          <h3>Обсуждение</h3>
          <span className="pill subtle">{feed.length} сообщений</span>
        </div>

        <div className="group-feed">
          {feed.map((message) => (
            <div className={`group-message ${message.author === 'Вы' ? 'own' : ''}`} key={message.id}>
              <span className="group-avatar" aria-hidden="true">{message.author.slice(0, 1)}</span>
              <div>
                <div className="group-message-head">
                  <strong>{message.author}</strong>
                  <span className="muted">{formatTime(message.sentAt)}</span>
                </div>
                <p>{message.text}</p>
              </div>
            </div>
          ))}
        </div>

        <div className="group-compose">
          <input
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') send();
            }}
            placeholder="Написать в группу…"
          />
          <button type="button" className="primary-button" onClick={send} disabled={!draft.trim()}>
            <Icon name="send" size={17} />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="page groups-page">
      <div className="page-head">
        <div>
          <h2>Группы</h2>
          <p className="muted">Профессиональные сообщества и клубы корпорации</p>
        </div>
      </div>

      <div className="group-list">
        {GROUPS.map((group) => {
          const isMember = joined.has(group.id);
          return (
            <article
              className="group-card"
              key={group.id}
              onClick={() => setSelectedId(group.id)}
              role="button"
              tabIndex={0}
              onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') setSelectedId(group.id);
              }}
            >
              <span
                className="group-avatar big"
                style={{ background: `linear-gradient(135deg, ${group.gradient[0]}, ${group.gradient[1]})` }}
                aria-hidden="true"
              >
                {group.emoji}
              </span>
              <div className="group-card-body">
                <strong>{group.name}</strong>
                <span className="muted">{formatMembers(group.members)} участников</span>
                <p>{group.description}</p>
              </div>
              <button
                type="button"
                className={`chip ${isMember ? 'active' : ''}`}
                onClick={(event) => {
                  event.stopPropagation();
                  toggleJoin(group.id);
                }}
              >
                {isMember ? 'В группе' : 'Вступить'}
              </button>
            </article>
          );
        })}
      </div>
    </div>
  );
}
