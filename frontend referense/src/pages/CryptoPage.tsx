import { useCallback, useEffect, useMemo, useState } from 'react';
import { Icon } from '../components/Icon';
import { Sparkline } from '../components/Sparkline';
import { loadCoins, type Coin, type CoinSource } from '../data/crypto';

type Range = '1d' | '7d';

function formatUsd(value: number): string {
  return new Intl.NumberFormat('ru-RU', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: value >= 100 ? 0 : value >= 1 ? 2 : 4,
  }).format(value);
}

function formatCompact(value: number): string {
  return new Intl.NumberFormat('ru-RU', {
    notation: 'compact',
    maximumFractionDigits: 2,
  }).format(value);
}

function formatPercent(value: number): string {
  const sign = value >= 0 ? '+' : '';
  return `${sign}${value.toFixed(2)}%`;
}

function sliceRange(values: number[], range: Range): number[] {
  if (range === '7d' || values.length < 10) return values;
  return values.slice(Math.floor(values.length * 0.86));
}

const SOURCE_LABEL: Record<CoinSource['source'], string> = {
  live: 'CoinGecko · live',
  api: 'Aurora API',
  demo: 'демо-данные',
};

export function CryptoPage() {
  const [state, setState] = useState<CoinSource | null>(null);
  const [loading, setLoading] = useState(true);
  const [range, setRange] = useState<Range>('7d');
  const [selected, setSelected] = useState<Coin | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const next = await loadCoins();
    setState(next);
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const coins = state?.coins ?? [];
  const best = useMemo(
    () => [...coins].sort((a, b) => b.change24h - a.change24h)[0],
    [coins],
  );

  const selectedSeries = selected ? sliceRange(selected.spark, range) : [];

  return (
    <div className="page crypto-page">
      <div className="page-head">
        <div>
          <h2>Криптовалюты</h2>
          <p className="muted">
            {state
              ? `Обновлено ${new Date(state.updatedAt).toLocaleTimeString('ru-RU', {
                  hour: '2-digit',
                  minute: '2-digit',
                })}`
              : 'Загрузка курсов'}
          </p>
        </div>
        <button
          type="button"
          className="icon-button"
          onClick={() => void load()}
          disabled={loading}
          title="Обновить"
        >
          <Icon name="refresh" size={20} />
        </button>
      </div>

      <div className="crypto-toolbar">
        <div className="segmented">
          <button
            type="button"
            className={range === '1d' ? 'active' : ''}
            onClick={() => setRange('1d')}
          >
            1Д
          </button>
          <button
            type="button"
            className={range === '7d' ? 'active' : ''}
            onClick={() => setRange('7d')}
          >
            7Д
          </button>
        </div>
        {state ? (
          <span className={`source-badge source-${state.source}`}>
            {SOURCE_LABEL[state.source]}
          </span>
        ) : null}
      </div>

      {best ? (
        <div className="crypto-hero">
          <div>
            <span className="muted">Лидер роста · 24ч</span>
            <strong>
              {best.name} {formatPercent(best.change24h)}
            </strong>
          </div>
          <Sparkline values={sliceRange(best.spark, range)} positive={best.change24h >= 0} width={120} height={42} />
        </div>
      ) : null}

      <div className="coin-list">
        {loading && !state
          ? Array.from({ length: 6 }).map((_, index) => (
              <div className="coin-row skeleton" key={index} />
            ))
          : coins.map((coin) => {
              const up = coin.change24h >= 0;
              return (
                <button
                  type="button"
                  className="coin-row"
                  key={coin.id}
                  onClick={() => setSelected(coin)}
                >
                  <div className="coin-avatar" aria-hidden="true">
                    {coin.image ? <img src={coin.image} alt="" /> : coin.symbol.slice(0, 3).toUpperCase()}
                  </div>
                  <div className="coin-name">
                    <strong>{coin.name}</strong>
                    <span className="muted">{coin.symbol.toUpperCase()}</span>
                  </div>
                  <Sparkline values={sliceRange(coin.spark, range)} positive={up} width={74} height={30} filled={false} />
                  <div className="coin-price">
                    <strong>{formatUsd(coin.price)}</strong>
                    <span className={up ? 'up' : 'down'}>{formatPercent(coin.change24h)}</span>
                  </div>
                </button>
              );
            })}
      </div>

      {selected ? (
        <div className="sheet-backdrop" onClick={() => setSelected(null)}>
          <div className="sheet" onClick={(event) => event.stopPropagation()}>
            <div className="sheet-head">
              <div className="coin-avatar big" aria-hidden="true">
                {selected.image ? <img src={selected.image} alt="" /> : selected.symbol.slice(0, 3).toUpperCase()}
              </div>
              <div>
                <h3>{selected.name}</h3>
                <p className="muted">
                  {selected.symbol.toUpperCase()} · капитализация {formatCompact(selected.marketCap)} $
                </p>
              </div>
              <button type="button" className="icon-button" onClick={() => setSelected(null)}>
                <Icon name="close" size={18} />
              </button>
            </div>

            <div className="coin-big-price">
              <strong>{formatUsd(selected.price)}</strong>
              <span className={selected.change24h >= 0 ? 'up' : 'down'}>
                {formatPercent(selected.change24h)} за 24ч
              </span>
            </div>

            <Sparkline values={selectedSeries} positive={selected.change24h >= 0} width={320} height={120} />

            <div className="coin-stats">
              <div>
                <span className="muted">Минимум</span>
                <strong>{formatUsd(Math.min(...selectedSeries))}</strong>
              </div>
              <div>
                <span className="muted">Максимум</span>
                <strong>{formatUsd(Math.max(...selectedSeries))}</strong>
              </div>
              <div>
                <span className="muted">Период</span>
                <strong>{range === '1d' ? '24 часа' : '7 дней'}</strong>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
