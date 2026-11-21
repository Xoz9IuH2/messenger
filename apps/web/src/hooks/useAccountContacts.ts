import { useCallback, useEffect, useState } from 'react';
import type { UserPreview } from '@messenger/shared';
import { apiRequest } from '../lib/api';

/**
 * Контакты аккаунта с сервера (`GET /contacts`).
 *
 * Их сохраняет мобильное приложение, когда импортирует телефонную книгу,
 * поэтому в вебе видны те же люди. Пока эндпоинт не развёрнут, `supported`
 * остаётся `false`, и блок «Из контактов» просто не показывается — ничего
 * не выглядит сломанным.
 */
export function useAccountContacts() {
  const [contacts, setContacts] = useState<UserPreview[]>([]);
  const [supported, setSupported] = useState(false);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const list = await apiRequest<UserPreview[]>('/contacts');
      setContacts(list);
      setSupported(true);
    } catch {
      setSupported(false);
      setContacts([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return { contacts, supported, loading, reload: load };
}
