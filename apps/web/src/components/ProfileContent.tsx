import { useState } from 'react';
import { Limits } from '@messenger/shared';
import { ApiRequestError, apiRequest } from '../lib/api';
import { useAuth } from '../lib/auth-context';
import { toInitials } from '../lib/format';

type AvatarTheme = 'amethyst' | 'lavender' | 'night' | 'sky';

const AVATAR_THEMES: { id: AvatarTheme; label: string; color: string }[] = [
  { id: 'amethyst', label: 'Аметист', color: '#7c3aed' },
  { id: 'lavender', label: 'Лаванда', color: '#a78bfa' },
  { id: 'night', label: 'Ночь', color: '#3b2a6b' },
  { id: 'sky', label: 'Сияние', color: '#c4b5fd' },
];

interface Props {
  onOpenSettings: () => void;
}

export function ProfileContent({ onOpenSettings }: Props) {
  const { user } = useAuth();
  const [theme, setTheme] = useState<AvatarTheme>('amethyst');

  const [email, setEmail] = useState('');
  const [emailOpen, setEmailOpen] = useState(false);
  const [emailStatus, setEmailStatus] = useState<string | null>(null);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [emailLoading, setEmailLoading] = useState(false);

  const activeColor =
    AVATAR_THEMES.find((t) => t.id === theme)?.color ?? '#7c3aed';

  const registeredAt = new Date(user.createdAt).toLocaleDateString('ru-RU', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  async function saveEmail() {
    const cleanEmail = email.trim();
    if (!cleanEmail || cleanEmail.length > Limits.emailMax) {
      setEmailError('Введите корректный email');
      return;
    }

    setEmailError(null);
    setEmailLoading(true);
    try {
      // PATCH /users/me/email отвечает 204 и не возвращает адрес.
      await apiRequest<void>('/users/me/email', {
        method: 'PATCH',
        body: JSON.stringify({ email: cleanEmail }),
      });
      setEmailStatus(cleanEmail);
      setEmail('');
      setEmailOpen(false);
    } catch (err) {
      if (err instanceof ApiRequestError && err.status === 409) {
        setEmailError('Этот email уже привязан к другому аккаунту');
      } else if (err instanceof ApiRequestError && err.status === 400) {
        setEmailError('Некорректный email');
      } else {
        setEmailError(
          err instanceof Error ? err.message : 'Не удалось привязать email',
        );
      }
    } finally {
      setEmailLoading(false);
    }
  }

  return (
    <>
      <div className="profile-block">
        <div
          className="profile-avatar-xl"
          style={{ background: activeColor }}
        >
          {toInitials(user.username)}
        </div>
        <div className="profile-name-xl">@{user.username}</div>
        <div className="profile-handle">в Aurora с {registeredAt}</div>
      </div>

      <div className="section-title">ОФОРМЛЕНИЕ АВАТАРА</div>
      <div className="theme-row">
        {AVATAR_THEMES.map((t) => (
          <button
            key={t.id}
            type="button"
            className={`theme-dot ${theme === t.id ? 'active' : ''}`}
            onClick={() => setTheme(t.id)}
          >
            <span className="theme-circle" style={{ background: t.color }}>
              {theme === t.id ? (
                <i className="fas fa-check" style={{ color: '#fff' }} />
              ) : null}
            </span>
            <span
              className="theme-label"
              style={{
                color:
                  theme === t.id ? 'var(--primary)' : 'var(--text-gray)',
              }}
            >
              {t.label}
            </span>
          </button>
        ))}
      </div>

      <div className="section-title">АККАУНТ</div>
      <div className="card">
        <div className="tx-row">
          <div className="tx-icon negative">
            <i className="fas fa-user" />
          </div>
          <div className="tx-body">
            <div className="tx-title">Имя пользователя</div>
            <div className="tx-subtitle">@{user.username}</div>
          </div>
        </div>
        <div className="tx-row">
          <div className="tx-icon negative">
            <i className="fas fa-calendar" />
          </div>
          <div className="tx-body">
            <div className="tx-title">Дата регистрации</div>
            <div className="tx-subtitle">{registeredAt}</div>
          </div>
        </div>
        <div className="tx-row">
          <div className="tx-icon negative">
            <i className="fas fa-envelope" />
          </div>
          <div className="tx-body">
            <div className="tx-title">Email</div>
            <div className="tx-subtitle">
              {emailStatus ?? 'Нужен для восстановления пароля'}
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setEmailError(null);
              setEmailOpen((open) => !open);
            }}
            style={{
              border: 0,
              background: 'transparent',
              color: 'var(--primary)',
              fontWeight: 600,
              fontSize: 13,
              cursor: 'pointer',
            }}
          >
            {emailOpen ? 'Отмена' : emailStatus ? 'Изменить' : 'Привязать'}
          </button>
        </div>
        {emailOpen ? (
          <div style={{ padding: '0 0 16px' }}>
            <div className="auth-input">
              <i className="fas fa-envelope" />
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="email@example.com"
                autoComplete="email"
                maxLength={Limits.emailMax}
              />
            </div>
            {emailError ? (
              <div className="banner error" style={{ marginTop: 10 }}>
                {emailError}
              </div>
            ) : null}
            <button
              type="button"
              className="auth-btn"
              disabled={emailLoading}
              onClick={() => void saveEmail()}
            >
              {emailLoading ? 'Сохраняем…' : 'Привязать email'}
            </button>
          </div>
        ) : null}
        <div
          className="tx-row last"
          onClick={onOpenSettings}
          role="button"
          tabIndex={0}
          style={{ cursor: 'pointer' }}
        >
          <div className="tx-icon negative">
            <i className="fas fa-cog" />
          </div>
          <div className="tx-body">
            <div className="tx-title">Настройки</div>
            <div className="tx-subtitle">Уведомления, приватность</div>
          </div>
          <i className="fas fa-chevron-right" style={{ color: '#ccc' }} />
        </div>
      </div>
    </>
  );
}