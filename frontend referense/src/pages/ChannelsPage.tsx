import { useEffect, useMemo, useState } from 'react';
import { Icon } from '../components/Icon';
import { CHANNELS, formatSubscribers, type Channel } from '../data/channels';

const SUBS_KEY = 'aurora.hub.channels.subs.v1';
const LIKES_KEY = 'aurora.hub.channels.likes.v1';

function loadSet(key: string): Set<string> {
  try {
    const raw = localStorage.getItem(key);
    return new Set<string>(raw ? (JSON.parse(raw) as string[]) : []);
  } catch {
    return new Set();
  }
}

function relativeTime(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const minutes = Math.floor(diff / 60_000);
  if (minutes < 60) return `${Math.max(minutes, 1)} мин назад`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} ч назад`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days} дн назад`;
  return new Date(iso).toLocaleDateString('ru-RU', { day: '2-digit', month: 'short' });
}

export function ChannelsPage() {
  const [subs, setSubs] = useState<Set<string>>(() => loadSet(SUBS_KEY));
  const [likes, setLikes] = useState<Set<string>>(() => loadSet(LIKES_KEY));
  const [selectedId, setSelectedId] = useState<string | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(SUBS_KEY, JSON.stringify([...subs]));
    } catch {
      /* ignore */
    }
  }, [subs]);

  useEffect(() => {
    try {
      localStorage.setItem(LIKES_KEY, JSON.stringify([...likes]));
    } catch {
      /* ignore */
    }
  }, [likes]);

  const selected = useMemo(
    () => CHANNELS.find((channel) => channel.id === selectedId) ?? null,
    [selectedId],
  );

  const toggleSub = (id: string) => {
    setSubs((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleLike = (id: string) => {
    setLikes((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const renderSubscribe = (channel: Channel, wide = false) => {
    const active = subs.has(channel.id);
    return (
      <button
        type="button"
        className={`${wide ? 'secondary-button' : 'chip'} ${active ? 'active' : ''}`}
        onClick={(event) => {
          event.stopPropagation();
          toggleSub(channel.id);
        }}
      >
        {active ? 'Вы подписаны' : 'Подписаться'}
      </button>
    );
  };

  if (selected) {
    return (
      <div className="page channels-page">
        <div className="page-head">
          <button type="button" className="icon-button" onClick={() => setSelectedId(null)}>
            <Icon name="arrow-left" size={20} />
          </button>
          <div>
            <h2>{selected.name}</h2>
            <p className="muted">
              {selected.handle} · {formatSubscribers(selected.subscribers + (subs.has(selected.id) ? 1 : 0))} подписчиков
            </p>
          </div>
          {renderSubscribe(selected, true)}
        </div>

        <div
          className="channel-cover"
          style={{ background: `linear-gradient(135deg, ${selected.gradient[0]}, ${selected.gradient[1]})` }}
          aria-hidden="true"
        >
          <span>{selected.emoji}</span>
        </div>

        <p className="channel-description">{selected.description}</p>

        <div className="post-list">
          {selected.posts.map((post) => {
            const liked = likes.has(post.id);
            return (
              <article className="post-card" key={post.id}>
                <div className="post-meta">
                  <span className="post-avatar" style={{ background: selected.gradient[0] }}>
                    {selected.emoji}
                  </span>
                  <div>
                    <strong>{selected.name}</strong>
                    <span className="muted"> · {relativeTime(post.publishedAt)}</span>
                  </div>
                </div>
                <p className="post-text">{post.text}</p>
                <div className="post-actions">
                  <button
                    type="button"
                    className={`post-like ${liked ? 'active' : ''}`}
                    onClick={() => toggleLike(post.id)}
                  >
                    <Icon name="heart" size={16} />
                    {post.likes + (liked ? 1 : 0)}
                  </button>
                  <span className="muted">Поделиться</span>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div className="page channels-page">
      <div className="page-head">
        <div>
          <h2>Каналы</h2>
          <p className="muted">Новости и обновления подразделений корпорации</p>
        </div>
      </div>

      <div className="channel-list">
        {CHANNELS.map((channel) => (
          <button
            type="button"
            className="channel-row"
            key={channel.id}
            onClick={() => setSelectedId(channel.id)}
          >
            <span
              className="channel-avatar"
              style={{ background: `linear-gradient(135deg, ${channel.gradient[0]}, ${channel.gradient[1]})` }}
              aria-hidden="true"
            >
              {channel.emoji}
            </span>
            <span className="channel-info">
              <strong>{channel.name}</strong>
              <span className="muted">
                {channel.handle} · {formatSubscribers(channel.subscribers)} подписчиков
              </span>
              <span className="channel-preview">{channel.posts[0]?.text}</span>
            </span>
            {renderSubscribe(channel)}
          </button>
        ))}
      </div>
    </div>
  );
}
