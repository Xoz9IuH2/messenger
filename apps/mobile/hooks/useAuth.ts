import { useState } from 'react';
import { router } from 'expo-router';
import { apiRequest } from '../lib/api';
import {
  saveToken,
  saveUser,
  removeToken,
  getUser,
} from '../lib/auth-storage';
import { errorMessage } from '../lib/error-message';
import { emitAuthChanged } from '../lib/auth-events';
import { unregisterForPush } from '../lib/push';
import { clearContactsCache } from './useContactImport';
import type { LoginResponse, AuthUser } from '@messenger/shared';

export function useAuth() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const login = async (username: string, password: string) => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<LoginResponse>('/auth/login', {
        method: 'POST',
        body: { username, password },
      });
      await saveToken(res.accessToken);
      await saveUser(res.user);
      emitAuthChanged();
      return res;
    } catch (e: unknown) {
      setError(errorMessage(e, 'Ошибка входа'));
      throw e;
    } finally {
      setLoading(false);
    }
  };

  const register = async (username: string, password: string) => {
    setLoading(true);
    setError(null);
    try {
      await apiRequest<AuthUser>('/auth/register', {
        method: 'POST',
        body: { username, password },
      });
      return await login(username, password);
    } catch (e: unknown) {
      setError(errorMessage(e, 'Ошибка регистрации'));
      throw e;
    } finally {
      setLoading(false);
    }
  };

  const logout = async () => {
    // Снимаем push-токен до удаления токена авторизации: иначе новый
    // владелец телефона получит чужие уведомления.
    const me = await getUser<AuthUser>();
    await unregisterForPush();
    await clearContactsCache(me?.id ?? null);
    await removeToken();
    emitAuthChanged();
    router.replace('/auth/login');
  };

  return { login, register, logout, loading, error };
}