import { FormEvent, useState } from 'react';
import { Link } from 'react-router-dom';
import { Limits, type ForgotPasswordRequest } from '@messenger/shared';
import { ApiRequestError, apiRequest } from '../lib/api';

/**
 * POST /auth/forgot-password. Сервер отвечает 204 и не раскрывает, есть ли
 * аккаунт с таким email, поэтому после успеха показываем нейтральный текст.
 */
export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError(null);

    const cleanEmail = email.trim();
    if (!cleanEmail || cleanEmail.length > Limits.emailMax) {
      setError('Введите корректный email');
      return;
    }

    setLoading(true);
    try {
      const body: ForgotPasswordRequest = { email: cleanEmail };
      await apiRequest<void>('/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify(body),
      });
      setSent(true);
    } catch (err) {
      if (err instanceof ApiRequestError && err.status === 429) {
        setError('Слишком много запросов. Попробуйте позже.');
      } else if (err instanceof ApiRequestError && err.status === 400) {
        setError('Похоже, адрес введён неверно.');
      } else {
        setError(
          err instanceof Error ? err.message : 'Не удалось отправить письмо',
        );
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="auth-screen">
      <form className="auth-card" onSubmit={submit}>
        <div className="auth-logo">
          <i className="fas fa-key" />
        </div>

        <h1>Сброс пароля</h1>
        <p>
          Укажите email, привязанный к аккаунту, — мы отправим ссылку для смены
          пароля.
        </p>

        {sent ? (
          <>
            <div className="banner success">
              Если этот email привязан к аккаунту, письмо со ссылкой уже
              отправлено. Проверьте почту и папку «Спам».
            </div>
            <Link
              className="auth-btn"
              to="/login"
              style={{ textAlign: 'center', textDecoration: 'none' }}
            >
              Вернуться ко входу
            </Link>
          </>
        ) : (
          <>
            <div className="auth-input">
              <i className="fas fa-envelope" />
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="email@example.com"
                autoComplete="email"
                aria-label="Email"
                maxLength={Limits.emailMax}
                autoFocus
              />
            </div>

            {error ? <div className="banner error">{error}</div> : null}

            <button type="submit" className="auth-btn" disabled={loading}>
              {loading ? 'Отправляем…' : 'Отправить ссылку'}
            </button>

            <p className="auth-switch">
              Вспомнили пароль? <Link to="/login">Войти</Link>
            </p>
          </>
        )}
      </form>
    </div>
  );
}
