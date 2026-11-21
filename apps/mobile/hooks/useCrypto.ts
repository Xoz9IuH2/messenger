import { useCallback, useEffect, useState } from 'react';
import type { CryptoMarketsResponse } from '@messenger/shared';
import { apiRequest } from '../lib/api';
import { errorMessage } from '../lib/error-message';

/**
 * Курсы криптовалют с сервера (`GET /crypto/markets`, топ-20 CoinGecko).
 *
 * Тот же эндпоинт, что использует веб (`CryptoPage`/`MobileCryptoView`) —
 * теперь и нативная мобилка показывает реальные курсы, а не заглушку.
 */
export function useCrypto() {
  const [data, setData] = useState<CryptoMarketsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const payload = await apiRequest<CryptoMarketsResponse>('/crypto/markets');
      setData(payload);
    } catch (e: unknown) {
      setError(errorMessage(e, 'Не удалось загрузить курсы'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return { data, loading, error, reload: load };
}
