import { useState } from 'react';

export interface AuthUser {
  id: string;
  username: string;
  name: string;
}

export function useAuth() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const login = async (email: string, password: string) => {
    setLoading(true);
    setError(null);
    try {
      // TODO: заменить на fetch POST /auth/login
      await new Promise((r) => setTimeout(r, 600));

      if (!email.includes('@') || password.length < 6) {
        throw new Error('Неверный email или пароль');
      }
      return { id: 'u1', username: email.split('@')[0], name: 'Пользователь' };
    } catch (e: any) {
      setError(e.message ?? 'Ошибка входа');
      throw e;
    } finally {
      setLoading(false);
    }
  };

  const register = async (
    email: string,
    username: string,
    password: string,
  ) => {
    setLoading(true);
    setError(null);
    try {
      // TODO: заменить на fetch POST /auth/register
      await new Promise((r) => setTimeout(r, 600));

      if (password.length < 6) throw new Error('Пароль от 6 символов');
      return { id: 'u1', username, name: username };
    } catch (e: any) {
      setError(e.message ?? 'Ошибка регистрации');
      throw e;
    } finally {
      setLoading(false);
    }
  };

  return { login, register, loading, error };
}