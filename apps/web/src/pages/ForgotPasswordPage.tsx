import { FormEvent, useState } from 'react';
import { Link } from 'react-router-dom';
import { Limits } from '@messenger/shared';
import { apiRequest } from '../lib/api';

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError(null);

    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail) {
      setError('Введите email');
      return;
    }

    setLoading(true);
    try {
      await apiRequest<void>('/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email: cleanEmail }),
      });
      setSent(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось отправить письмо');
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

        <h1>Восстановление пароля</h1>
        <p>Укажите email, привязанный к аккаунту. Мы отправим ссылку для сброса пароля.</p>

        {sent ? (
          <div className="banner" style={{ marginBottom: 12 }}>
            Если аккаунт с такой почтой существует, мы отправили письмо со ссылкой для восстановления.
            Проверьте почту (и папку «Спам»).
          </div>
        ) : (
          <>
            <div className="auth-input">
              <i className="fas fa-envelope" />
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Email"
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
          </>
        )}

        <p className="auth-switch">
          <Link to="/login">Вернуться ко входу</Link>
        </p>
      </form>
    </div>
  );
}
