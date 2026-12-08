import { FormEvent, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Limits, type ResetPasswordRequest } from '@messenger/shared';
import { ApiRequestError, apiRequest } from '../lib/api';
import { disconnectSocket } from '../lib/socket';

interface Props {
  /** Полный выход: очистить сохранённый токен и состояние сессии. */
  onDone: () => void;
}

/**
 * Публичная страница из письма: `${WEB_APP_URL}/reset-password?token=...`.
 * После успешной смены сервер отзывает все сессии (включая текущую), поэтому
 * чистим токен, закрываем сокет и уходим на экран входа.
 */
export function ResetPasswordPage({ onDone }: Props) {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const token = useMemo(() => params.get('token')?.trim() ?? '', [params]);

  const [password, setPassword] = useState('');
  const [password2, setPassword2] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError(null);

    if (password.length < Limits.passwordMin) {
      setError(`Пароль должен быть от ${Limits.passwordMin} символов`);
      return;
    }
    if (password.length > Limits.passwordMax) {
      setError(`Пароль должен быть не длиннее ${Limits.passwordMax} символов`);
      return;
    }
    if (password !== password2) {
      setError('Пароли не совпадают');
      return;
    }

    setLoading(true);
    try {
      const body: ResetPasswordRequest = { token, password };
      await apiRequest<void>('/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify(body),
      });

      disconnectSocket();
      onDone();
      navigate('/login', { replace: true, state: { reset: true } });
    } catch (err) {
      if (err instanceof ApiRequestError && err.status === 429) {
        setError('Слишком много попыток. Попробуйте позже.');
      } else if (err instanceof ApiRequestError && err.status === 400) {
        setError('Ссылка недействительна или устарела.');
      } else {
        setError(
          err instanceof Error ? err.message : 'Не удалось сменить пароль',
        );
      }
    } finally {
      setLoading(false);
    }
  }

  if (!token) {
    return (
      <div className="auth-screen">
        <div className="auth-card">
          <div className="auth-logo">
            <i className="fas fa-link" />
          </div>
          <h1>Ссылка недействительна</h1>
          <p>В ссылке нет токена. Запросите письмо ещё раз.</p>
          <Link
            className="auth-btn"
            to="/forgot-password"
            style={{ textAlign: 'center', textDecoration: 'none' }}
          >
            Запросить новую ссылку
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="auth-screen">
      <form className="auth-card" onSubmit={submit}>
        <div className="auth-logo">
          <i className="fas fa-lock" />
        </div>

        <h1>Новый пароль</h1>
        <p>
          Придумайте новый пароль. После смены все устройства выйдут из
          аккаунта — нужно войти заново.
        </p>

        <div className="auth-input">
          <i className="fas fa-lock" />
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder={`Новый пароль (от ${Limits.passwordMin} символов)`}
            autoComplete="new-password"
            aria-label="Новый пароль"
            minLength={Limits.passwordMin}
            maxLength={Limits.passwordMax}
            autoFocus
          />
        </div>

        <div className="auth-input">
          <i className="fas fa-lock" />
          <input
            type="password"
            value={password2}
            onChange={(e) => setPassword2(e.target.value)}
            placeholder="Повторите пароль"
            autoComplete="new-password"
            aria-label="Повтор пароля"
            minLength={Limits.passwordMin}
            maxLength={Limits.passwordMax}
          />
        </div>

        {error ? (
          <div className="banner error">
            <span>{error}</span>
            <Link className="banner-retry" to="/forgot-password">
              Новая ссылка
            </Link>
          </div>
        ) : null}

        <button type="submit" className="auth-btn" disabled={loading}>
          {loading ? 'Сохраняем…' : 'Сменить пароль'}
        </button>
      </form>
    </div>
  );
}
