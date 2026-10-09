import { useCallback, useEffect, useState } from 'react';
import type { CryptoCoin, CryptoMarketsResponse } from '@messenger/shared';
import { API_URL } from '../../config';

const usd = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  maximumFractionDigits: 2,
});



function formatChange(value: number): string {
  const sign = value > 0 ? '+' : '';
  return `${sign}${value.toFixed(2)}%`;
}

export function MobileCryptoView() {
  const [data, setData] = useState<CryptoMarketsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch(`${API_URL}/crypto/markets`);
      if (!response.ok) throw new Error('Не удалось загрузить курсы');
      const payload = (await response.json()) as CryptoMarketsResponse;
      setData(payload);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка загрузки');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <>
      <div className="mobile-header">
        <div>
          <h1>Крипта</h1>
          <p>
            {data
              ? `Обновлено ${new Date(data.updatedAt).toLocaleTimeString('ru-RU')}`
              : 'Топ-20 по капитализации'}
          </p>
        </div>
        <button
          type="button"
          className="mobile-refresh"
          onClick={() => void load()}
          disabled={loading}
          aria-label="Обновить"
        >
          <i className={`fas ${loading ? 'fa-spinner fa-spin' : 'fa-sync'}`} />
        </button>
      </div>

      <div className="mobile-content">
        {error ? <div className="banner error">{error}</div> : null}

        {loading ? (
          <div className="empty">Загрузка…</div>
        ) : (
          (data?.coins ?? []).map((coin: CryptoCoin) => {
            const up = coin.priceChangePercentage24h >= 0;
            return (
              <div key={coin.id} className="mobile-coin">
                <img src={coin.image} alt="" width={32} height={32} />
                <div className="mobile-coin-body">
                  <div className="mobile-coin-name">{coin.name}</div>
                  <div className="mobile-coin-symbol">
                    {coin.symbol.toUpperCase()}
                  </div>
                </div>
                <div className="mobile-coin-right">
                  <div className="mobile-coin-price">
                    {usd.format(coin.currentPrice)}
                  </div>
                  <div className={`mobile-coin-change ${up ? 'up' : 'down'}`}>
                    {formatChange(coin.priceChangePercentage24h)}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </>
  );
}