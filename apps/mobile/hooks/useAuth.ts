import { useState } from 'react';
import { apiRequest } from '../lib/api';
import { saveToken, saveUser, removeToken } from '../lib/auth-storage';

export interface AuthUser {
  id: string;
  username: string;
  createdAt: string;
}

export interface LoginResponse {
  accessToken: string;
  user: AuthUser;
}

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
      // сразу логинимся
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
  };

  return { login, register, logout, loading, error };
}