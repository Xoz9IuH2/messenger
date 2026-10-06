import { useState } from 'react';
import { router } from 'expo-router';
import { apiRequest } from '../lib/api';
import { saveToken, saveUser, removeToken } from '../lib/auth-storage';
import { emitAuthChanged } from '../lib/auth-events';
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
    } catch (e: any) {
      setError(e.message ?? 'Ошибка входа');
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
    } catch (e: any) {
      setError(e.message ?? 'Ошибка регистрации');
      throw e;
    } finally {
      setLoading(false);
    }
  };

  const logout = async () => {
    await removeToken();
    emitAuthChanged();
    router.replace('/auth/login');
  };

  return { login, register, logout, loading, error };
}