import { useCallback, useEffect, useState } from 'react';
import {
  formatChangePercent,
  formatCompactUsd,
  formatUsd,
  type CryptoCoin,
  type CryptoMarketsResponse,
} from '@messenger/shared';
import { apiRequest } from '../lib/api';

export function CryptoPage() {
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
      <div className="content-header">
        <h2>Курсы криптовалют</h2>
        <p>
          {data
            ? `Обновлено ${new Date(data.updatedAt).toLocaleTimeString('ru-RU')}`
            : 'Топ-20 по капитализации'}
        </p>
        <button
          type="button"
          onClick={() => void load()}
          disabled={loading}
          style={{ marginTop: 12 }}
        >
          {loading ? 'Загрузка…' : 'Обновить'}
        </button>
      </div>

      <div className="content-body">
        {error ? <div className="banner error">{error}</div> : null}

        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>#</th>
                <th>Монета</th>
                <th>Цена</th>
                <th>24ч</th>
                <th>Капитализация</th>
              </tr>
            </thead>
            <tbody>
              {(data?.coins ?? []).map((coin: CryptoCoin) => {
                const up = coin.priceChangePercentage24h >= 0;
                return (
                  <tr key={coin.id}>
                    <td>{coin.marketCapRank}</td>
                    <td>
                      <div className="coin">
                        <img src={coin.image} alt="" width={24} height={24} />
                        <div>
                          <strong>{coin.name}</strong>
                          <span>{coin.symbol.toUpperCase()}</span>
                        </div>
                      </div>
                    </td>
                    <td>{formatUsd(coin.currentPrice)}</td>
                    <td className={up ? 'up' : 'down'}>
                      {formatChangePercent(coin.priceChangePercentage24h)}
                    </td>
                    <td>{formatCompactUsd(coin.marketCap)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          {!loading && !error && data?.coins.length === 0 ? (
            <div className="empty">Нет данных</div>
          ) : null}
        </div>
      </div>
    </>
  );
}