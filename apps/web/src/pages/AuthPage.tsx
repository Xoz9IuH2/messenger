import { FormEvent, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Limits,
  type AuthCredentials,
  type LoginResponse,
  type User,
} from '@messenger/shared';
import { apiRequest } from '../lib/api';
import { saveSession } from '../lib/session';

interface AuthPageProps {
  mode: 'login' | 'register';
  onAuthed: (token: string, user: User) => void;
}

export function AuthPage({ mode, onAuthed }: AuthPageProps) {
  const navigate = useNavigate();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [password2, setPassword2] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const isRegister = mode === 'register';

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError(null);

    const cleanUsername = username.trim().replace(/^@+/, '');

    if (cleanUsername.length < Limits.usernameMin) {
      setError(`Имя должно быть от ${Limits.usernameMin} символов`);
      return;
    }
    if (password.length < Limits.passwordMin) {
      setError(`Пароль должен быть от ${Limits.passwordMin} символов`);
      return;
    }
    if (isRegister && password !== password2) {
      setError('Пароли не совпадают');
      return;
    }

    setLoading(true);
    try {
      const credentials: AuthCredentials = {
        username: cleanUsername,
        password,
      };

      if (isRegister) {
        await apiRequest<User>('/auth/register', {
          method: 'POST',
          body: JSON.stringify(credentials),
        });
      }

      const session = await apiRequest<LoginResponse>('/auth/login', {
        method: 'POST',
        body: JSON.stringify(credentials),
      });

      saveSession(session.accessToken, session.user);
      onAuthed(session.accessToken, session.user);
      navigate('/');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось войти');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="auth-screen">
      <form className="auth-card" onSubmit={submit}>
        <div className="auth-logo">
          <i className="fas fa-bolt" />
        </div>

        <h1>{isRegister ? 'Создать аккаунт' : 'Aurora'}</h1>
        <p>{isRegister ? 'Присоединяйтесь к Aurora' : 'Войдите, чтобы продолжить'}</p>

        <div className="auth-input">
          <i className="fas fa-at" />
          <input
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="@username"
            autoComplete="username"
            aria-label="Имя пользователя"
            minLength={Limits.usernameMin}
            maxLength={Limits.usernameMax}
            autoFocus
          />
        </div>

        <div className="auth-input">
          <i className="fas fa-lock" />
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder={`Пароль (от ${Limits.passwordMin} символов)`}
            autoComplete={isRegister ? 'new-password' : 'current-password'}
            aria-label="Пароль"
            minLength={isRegister ? Limits.passwordMin : 1}
            maxLength={Limits.passwordMax}
          />
        </div>

        {isRegister ? (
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
        ) : (
          <div style={{ textAlign: 'right', marginTop: -4, marginBottom: 8 }}>
            <Link to="/forgot-password">Забыли пароль?</Link>
          </div>
        )}

        {error ? <div className="banner error">{error}</div> : null}

        <button type="submit" className="auth-btn" disabled={loading}>
          {loading
            ? 'Подождите…'
            : isRegister
            ? 'Создать аккаунт'
            : 'Войти'}
        </button>

        <p className="auth-switch">
          {isRegister ? (
            <>
              Уже есть аккаунт? <Link to="/login">Войти</Link>
            </>
          ) : (
            <>
              Нет аккаунта? <Link to="/register">Зарегистрироваться</Link>
            </>
          )}
        </p>
      </form>
    </div>
  );
}
