import { useCallback, useEffect, useState } from 'react';
import type { CryptoCoin, CryptoMarketsResponse } from '@messenger/shared';
import { API_URL } from '../config';

const usd = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  maximumFractionDigits: 2,
});

const compactUsd = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  notation: 'compact',
  maximumFractionDigits: 1,
});

function formatChange(value: number): string {
  const sign = value > 0 ? '+' : '';
  return `${sign}${value.toFixed(2)}%`;
}

export function CryptoPage() {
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
                    <td>{usd.format(coin.currentPrice)}</td>
                    <td className={up ? 'up' : 'down'}>
                      {formatChange(coin.priceChangePercentage24h)}
                    </td>
                    <td>{compactUsd.format(coin.marketCap)}</td>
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