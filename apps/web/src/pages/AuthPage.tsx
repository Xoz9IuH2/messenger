import { FormEvent, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Limits,
  isValidEmail,
  type AuthCredentials,
  type LoginResponse,
  type RegisterRequest,
  type User,
} from '@messenger/shared';
import { apiRequest } from '../lib/api';
import { saveSession } from '../lib/session';
import { QrLoginPanel } from '../components/QrLoginPanel';

interface AuthPageProps {
  mode: 'login' | 'register';
  onAuthed: (token: string, user: User) => void;
}

export function AuthPage({ mode, onAuthed }: AuthPageProps) {
  const navigate = useNavigate();
  const location = useLocation();
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [password2, setPassword2] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  // Вход по QR-коду — альтернатива паролю на экране входа.
  const [qrMode, setQrMode] = useState(false);

  const isRegister = mode === 'register';

  // Пришли сюда после успешного сброса пароля (ResetPasswordPage передаёт state).
  const resetDone = Boolean(
    (location.state as { reset?: boolean } | null)?.reset,
  );

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError(null);

    const cleanUsername = username.trim().replace(/^@+/, '');
    const cleanEmail = email.trim();

    if (isRegister) {
      // При регистрации нужны оба поля: имя и почта (почта — для сброса пароля).
      if (
        cleanUsername.length < Limits.usernameMin ||
        cleanUsername.length > Limits.usernameMax
      ) {
        setError(
          `Имя должно быть от ${Limits.usernameMin} до ${Limits.usernameMax} символов`,
        );
        return;
      }
      if (!isValidEmail(cleanEmail)) {
        setError('Укажите корректный email — он нужен для восстановления пароля');
        return;
      }
    } else {
      // При входе пользователь сам выбирает: имя пользователя или email.
      const filled = [cleanUsername, cleanEmail].filter(Boolean);
      if (filled.length === 0) {
        setError('Введите имя пользователя или email');
        return;
      }
      if (filled.length > 1) {
        setError('Заполните только одно поле: имя пользователя или email');
        return;
      }
      if (cleanUsername && cleanUsername.length < Limits.usernameMin) {
        setError(`Имя должно быть от ${Limits.usernameMin} символов`);
        return;
      }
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
      if (isRegister) {
        const body: RegisterRequest = {
          username: cleanUsername,
          password,
          email: cleanEmail,
        };
        await apiRequest<User>('/auth/register', {
          method: 'POST',
          body: JSON.stringify(body),
        });
      }

      // На провод уходит выбранный идентификатор в поле username.
      const credentials: AuthCredentials = {
        username: cleanUsername || cleanEmail,
        password,
      };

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

  if (!isRegister && qrMode) {
    return (
      <div className="auth-screen">
        <div className="auth-card">
          <div className="auth-logo">
            <i className="fas fa-bolt" />
          </div>
          <QrLoginPanel
            onAuthed={(token, nextUser) => {
              onAuthed(token, nextUser);
              navigate('/');
            }}
            onUsePassword={() => setQrMode(false)}
          />
        </div>
      </div>
    );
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
            placeholder={isRegister ? '@username' : 'Имя пользователя'}
            autoComplete="username"
            aria-label="Имя пользователя"
            minLength={Limits.usernameMin}
            maxLength={isRegister ? Limits.usernameMax : Limits.emailMax}
            autoFocus
          />
        </div>

        <div className="auth-input">
          <i className="fas fa-envelope" />
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder={
              isRegister ? 'Email для восстановления пароля' : 'Email'
            }
            autoComplete="email"
            aria-label="Email"
            maxLength={Limits.emailMax}
            required={isRegister}
          />
        </div>

        {!isRegister ? (
          <p className="auth-hint">
            Заполните имя пользователя или email — по чему удобнее
          </p>
        ) : null}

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
        ) : null}

        {resetDone && !error ? (
          <div className="banner success">
            Пароль изменён. Войдите с новым паролем.
          </div>
        ) : null}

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

        {!isRegister ? (
          <p className="auth-switch" style={{ marginTop: 0 }}>
            <Link to="/forgot-password">Забыли пароль?</Link>
          </p>
        ) : null}

        {!isRegister ? (
          <button
            type="button"
            className="auth-qr-link"
            onClick={() => setQrMode(true)}
          >
            <i className="fas fa-qrcode" /> Войти по QR-коду
          </button>
        ) : null}
      </form>
    </div>
  );
}