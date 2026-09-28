import { FormEvent, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Limits, type AuthCredentials, type LoginResponse, type User } from '@messenger/shared';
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
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const isRegister = mode === 'register';

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const credentials = { username, password } satisfies AuthCredentials;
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
        <h1>{isRegister ? 'Регистрация' : 'Вход'}</h1>
        <p>Messenger — сначала аккаунт, потом чат.</p>
        <input
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          placeholder={`Имя (${Limits.usernameMin}–${Limits.usernameMax} символов)`}
          autoComplete="username"
          aria-label="Имя пользователя"
          minLength={Limits.usernameMin}
          maxLength={Limits.usernameMax}
        />
        <input
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder={`Пароль от ${Limits.passwordMin} символов`}
          autoComplete={isRegister ? 'new-password' : 'current-password'}
          aria-label="Пароль"
          minLength={isRegister ? Limits.passwordMin : 1}
          maxLength={Limits.passwordMax}
        />
        {error ? <div className="banner error">{error}</div> : null}
        <button type="submit" disabled={loading}>
          {loading ? 'Подождите...' : isRegister ? 'Создать аккаунт' : 'Войти'}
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
