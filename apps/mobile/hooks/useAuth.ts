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
import { disconnectSocket } from '../lib/socket';
import { unregisterForPush } from '../lib/push';
import { clearContactsCache } from './useContactImport';
import type { LoginResponse, AuthUser } from '@messenger/shared';

export function useAuth() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const login = async (identifier: string, password: string) => {
    setLoading(true);
    setError(null);
    try {
      // identifier — это имя пользователя или email: на экране входа это
      // отдельные поля, но на провод уходит выбранное значение.
      const res = await apiRequest<LoginResponse>('/auth/login', {
        method: 'POST',
        body: { username: identifier, password },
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

  const register = async (username: string, password: string, email?: string) => {
    setLoading(true);
    setError(null);
    try {
      await apiRequest<AuthUser>('/auth/register', {
        method: 'POST',
        body: email ? { username, password, email } : { username, password },
      });
      return await login(username, password);
    } catch (e: unknown) {
      setError(errorMessage(e, 'Ошибка регистрации'));
      throw e;
    } finally {
      setLoading(false);
    }
  };

  /**
   * Локальный выход: снять push-токен, очистить кэш контактов, закрыть сокет,
   * удалить сохранённый access-токен и уйти на экран входа. Общий путь для
   * обычного выхода и для сброса пароля (сервер уже отозвал все сессии).
   */
  const logoutLocally = async () => {
    // Снимаем push-токен до удаления токена авторизации: иначе новый
    // владелец телефона получит чужие уведомления.
    const me = await getUser<AuthUser>();
    await unregisterForPush();
    await clearContactsCache(me?.id ?? null);
    disconnectSocket();
    await removeToken();
    emitAuthChanged();
    router.replace('/auth/login');
  };

  const logout = () => logoutLocally();

  /** POST /auth/forgot-password: всегда 204, существование аккаунта не раскрывается. */
  const forgotPassword = async (email: string) => {
    setLoading(true);
    setError(null);
    try {
      await apiRequest<void>('/auth/forgot-password', {
        method: 'POST',
        body: { email },
      });
    } catch (e: unknown) {
      setError(errorMessage(e, 'Не удалось отправить письмо'));
      throw e;
    } finally {
      setLoading(false);
    }
  };

  /** POST /auth/reset-password: меняет пароль и разлогинивает все устройства. */
  const resetPassword = async (token: string, password: string) => {
    setLoading(true);
    setError(null);
    try {
      await apiRequest<void>('/auth/reset-password', {
        method: 'POST',
        body: { token, password },
      });
      // Смена пароля повышает tokenVersion: старые access-токены и открытые
      // сокеты уже недействительны, поэтому чистим сессию локально.
      await logoutLocally();
    } catch (e: unknown) {
      setError(errorMessage(e, 'Не удалось сменить пароль'));
      throw e;
    } finally {
      setLoading(false);
    }
  };

  return {
    login,
    register,
    logout,
    forgotPassword,
    resetPassword,
    loading,
    error,
  };
}
