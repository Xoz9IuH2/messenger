import { useCallback, useEffect, useState } from 'react';
import {
  formatChangePercent,
  formatUsd,
  type CryptoCoin,
  type CryptoMarketsResponse,
} from '@messenger/shared';
import { apiRequest } from '../../lib/api';

export function MobileCryptoView() {
  const [data, setData] = useState<CryptoMarketsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const payload = await apiRequest<CryptoMarketsResponse>('/crypto/markets');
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
                    {formatUsd(coin.currentPrice)}
                  </div>
                  <div className={`mobile-coin-change ${up ? 'up' : 'down'}`}>
                    {formatChangePercent(coin.priceChangePercentage24h)}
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