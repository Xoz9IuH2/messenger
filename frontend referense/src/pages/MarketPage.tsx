import { useEffect, useMemo, useState } from 'react';
import { Icon } from '../components/Icon';
import {
  MARKET_CATEGORIES,
  MARKET_ITEMS,
  type MarketCategory,
  type MarketItem,
} from '../data/market';

type SortMode = 'new' | 'cheap' | 'expensive';

const FAV_KEY = 'aurora.hub.market.favorites.v1';

function formatPrice(value: number): string {
  if (value <= 0) return 'По договорённости';
  return new Intl.NumberFormat('ru-RU').format(value) + ' ₽';
}

function relativeDate(iso: string): string {
  const date = new Date(iso);
  const diff = Date.now() - date.getTime();
  const days = Math.floor(diff / 86_400_000);
  if (days <= 0) return 'сегодня';
  if (days === 1) return 'вчера';
  if (days < 7) return `${days} дн. назад`;
  return date.toLocaleDateString('ru-RU', { day: '2-digit', month: 'short' });
}

function loadFavorites(): Set<string> {
  try {
    const raw = localStorage.getItem(FAV_KEY);
    return new Set<string>(raw ? (JSON.parse(raw) as string[]) : []);
  } catch {
    return new Set();
  }
}

interface MarketPageProps {
  onOpenMessenger: () => void;
}

export function MarketPage({ onOpenMessenger }: MarketPageProps) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<MarketCategory | 'all'>('all');
  const [sort, setSort] = useState<SortMode>('new');
  const [favOnly, setFavOnly] = useState(false);
  const [favorites, setFavorites] = useState<Set<string>>(loadFavorites);
  const [selected, setSelected] = useState<MarketItem | null>(null);
  const [phoneVisible, setPhoneVisible] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(FAV_KEY, JSON.stringify([...favorites]));
    } catch {
      /* ignore */
    }
  }, [favorites]);

  const items = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    const filtered = MARKET_ITEMS.filter((item) => {
      if (category !== 'all' && item.category !== category) return false;
      if (favOnly && !favorites.has(item.id)) return false;
      if (!normalized) return true;
      return (
        item.title.toLowerCase().includes(normalized) ||
        item.description.toLowerCase().includes(normalized) ||
        item.location.toLowerCase().includes(normalized)
      );
    });
    return filtered.sort((a, b) => {
      if (sort === 'cheap') return a.price - b.price;
      if (sort === 'expensive') return b.price - a.price;
      return new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime();
    });
  }, [query, category, sort, favOnly, favorites]);

  const toggleFavorite = (id: string) => {
    setFavorites((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  if (selected) {
    const isFav = favorites.has(selected.id);
    return (
      <div className="page market-page">
        <div className="page-head">
          <button type="button" className="icon-button" onClick={() => { setSelected(null); setPhoneVisible(false); }}>
            <Icon name="arrow-left" size={20} />
          </button>
          <div>
            <h2>Объявление</h2>
            <p className="muted">{relativeDate(selected.publishedAt)} · {selected.location}</p>
          </div>
          <button
            type="button"
            className={`icon-button ${isFav ? 'active' : ''}`}
            onClick={() => toggleFavorite(selected.id)}
            title="В избранное"
          >
            <Icon name="heart" size={20} />
          </button>
        </div>

        <div
          className="market-detail-cover"
          style={{ background: `linear-gradient(135deg, ${selected.gradient[0]}, ${selected.gradient[1]})` }}
          aria-hidden="true"
        >
          <span>{selected.emoji}</span>
        </div>

        <div className="market-detail-body">
          <div className="market-price-row">
            <strong className="market-price big">{formatPrice(selected.price)}</strong>
            <span className="pill">{selected.condition}</span>
          </div>
          <h3>{selected.title}</h3>
          <p className="market-description">{selected.description}</p>

          <div className="seller-card">
            <div className="seller-avatar">{selected.seller.slice(0, 1)}</div>
            <div>
              <strong>{selected.seller}</strong>
              <p className="muted">Продавец · на Aurora с 2024</p>
            </div>
          </div>

          <div className="market-actions">
            <button type="button" className="primary-button" onClick={onOpenMessenger}>
              <Icon name="chat" size={18} />
              Написать продавцу
            </button>
            <button
              type="button"
              className="secondary-button"
              onClick={() => setPhoneVisible((value) => !value)}
            >
              {phoneVisible ? selected.phone : 'Показать телефон'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="page market-page">
      <div className="page-head">
        <div>
          <h2>Барахолка</h2>
          <p className="muted">Объявления сотрудников и подразделений корпорации</p>
        </div>
        <button
          type="button"
          className={`icon-button ${favOnly ? 'active' : ''}`}
          onClick={() => setFavOnly((value) => !value)}
          title="Только избранное"
        >
          <Icon name="heart" size={20} />
        </button>
      </div>

      <div className="search-field">
        <Icon name="search" size={18} />
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Что искать? Например, ноутбук"
          inputMode="search"
        />
        {query ? (
          <button type="button" className="icon-button tiny" onClick={() => setQuery('')}>
            <Icon name="close" size={16} />
          </button>
        ) : null}
      </div>

      <div className="chips-row">
        {MARKET_CATEGORIES.map((chip) => (
          <button
            type="button"
            key={chip.id}
            className={`chip ${category === chip.id ? 'active' : ''}`}
            onClick={() => setCategory(chip.id)}
          >
            {chip.label}
          </button>
        ))}
      </div>

      <div className="market-meta">
        <span className="muted">{items.length} объявлений</span>
        <select
          className="select"
          value={sort}
          onChange={(event) => setSort(event.target.value as SortMode)}
        >
          <option value="new">Сначала новые</option>
          <option value="cheap">Сначала дешевле</option>
          <option value="expensive">Сначала дороже</option>
        </select>
      </div>

      <div className="market-grid">
        {items.map((item) => {
          const isFav = favorites.has(item.id);
          return (
            <article
              className="market-card"
              key={item.id}
              onClick={() => setSelected(item)}
              role="button"
              tabIndex={0}
              onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') setSelected(item);
              }}
            >
              <div
                className="market-cover"
                style={{ background: `linear-gradient(135deg, ${item.gradient[0]}, ${item.gradient[1]})` }}
              >
                <span aria-hidden="true">{item.emoji}</span>
                <button
                  type="button"
                  className={`fav-button ${isFav ? 'active' : ''}`}
                  onClick={(event) => {
                    event.stopPropagation();
                    toggleFavorite(item.id);
                  }}
                  title="В избранное"
                >
                  <Icon name="heart" size={16} />
                </button>
              </div>
              <div className="market-card-body">
                <strong className="market-price">{formatPrice(item.price)}</strong>
                <p className="market-title">{item.title}</p>
                <div className="market-card-foot">
                  <span className="muted">{item.location}</span>
                  <span className="muted">{relativeDate(item.publishedAt)}</span>
                </div>
              </div>
            </article>
          );
        })}
      </div>

      {items.length === 0 ? (
        <div className="empty-state">
          <span aria-hidden="true">🔎</span>
          <p>Ничего не нашлось</p>
          <button
            type="button"
            className="secondary-button"
            onClick={() => { setQuery(''); setCategory('all'); setFavOnly(false); }}
          >
            Сбросить фильтры
          </button>
        </div>
      ) : null}
    </div>
  );
}
