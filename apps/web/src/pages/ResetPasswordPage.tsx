import { FormEvent, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Limits } from '@messenger/shared';
import { apiRequest } from '../lib/api';

export function ResetPasswordPage() {
  const [params] = useSearchParams();
  const token = useMemo(() => (params.get('token') ?? '').trim(), [params]);
  const [password, setPassword] = useState('');
  const [password2, setPassword2] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError(null);

    if (!token) {
      setError('Ссылка для восстановления недействительна: отсутствует токен.');
      return;
    }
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
      await apiRequest<void>('/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({ token, password }),
      });
      setDone(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось сменить пароль');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="auth-screen">
      <form className="auth-card" onSubmit={submit}>
        <div className="auth-logo">
          <i className="fas fa-lock-open" />
        </div>

        <h1>Новый пароль</h1>
        <p>Придумайте новый пароль для вашего аккаунта.</p>

        {!token ? (
          <div className="banner error">
            Ссылка для восстановления недействительна. Запросите новую ссылку.
          </div>
        ) : done ? (
          <div className="banner" style={{ marginBottom: 12 }}>
            Пароль изменён. Старые сессии завершены — войдите с новым паролем.
          </div>
        ) : (
          <>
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
                placeholder="Повторите новый пароль"
                autoComplete="new-password"
                aria-label="Повтор пароля"
                minLength={Limits.passwordMin}
                maxLength={Limits.passwordMax}
              />
            </div>

            {error ? <div className="banner error">{error}</div> : null}

            <button type="submit" className="auth-btn" disabled={loading}>
              {loading ? 'Сохраняем…' : 'Сменить пароль'}
            </button>
          </>
        )}

        <p className="auth-switch">
          <Link to="/login">Вернуться ко входу</Link>
        </p>
      </form>
    </div>
  );
}
