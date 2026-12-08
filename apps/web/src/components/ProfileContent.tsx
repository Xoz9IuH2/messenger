import { useState } from 'react';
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

  const activeColor =
    AVATAR_THEMES.find((t) => t.id === theme)?.color ?? '#7c3aed';

  const registeredAt = new Date(user.createdAt).toLocaleDateString('ru-RU', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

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