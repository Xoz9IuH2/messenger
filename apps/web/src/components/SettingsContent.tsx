import { useState } from 'react';
import { useAuth } from '../lib/auth-context';
import { useTheme } from '../lib/theme-context';
import { LayoutPicker } from './LayoutPicker';

export function SettingsContent() {
  const { logout } = useAuth();
  const [push, setPush] = useState(true);
  const [preview, setPreview] = useState(true);
  const [readReceipts, setReadReceipts] = useState(false);


  const { preference: themePref, setPreference: setThemePref } = useTheme();

  return (
    <>
      <div className="section-title">УВЕДОМЛЕНИЯ</div>
      <div className="setting-row">
        <div className="setting-icon">
          <i className="fas fa-bell" />
        </div>
        <div className="setting-info">
          <h4>Push-уведомления</h4>
          <p>Звук и вибрация</p>
        </div>
        <label className="switch">
          <input
            type="checkbox"
            checked={push}
            onChange={(e) => setPush(e.target.checked)}
          />
          <span className="slider" />
        </label>
      </div>
      <div className="setting-row">
        <div className="setting-icon">
          <i className="fas fa-comment-alt" />
        </div>
        <div className="setting-info">
          <h4>Текст в уведомлении</h4>
          <p>Превью сообщения</p>
        </div>
        <label className="switch">
          <input
            type="checkbox"
            checked={preview}
            onChange={(e) => setPreview(e.target.checked)}
          />
          <span className="slider" />
        </label>
      </div>

      <div className="section-title">ПРИВАТНОСТЬ</div>
      <div className="setting-row">
        <div className="setting-icon">
          <i className="fas fa-lock" />
        </div>
        <div className="setting-info">
          <h4>Отчёты о прочтении</h4>
          <p>Показывать галочки</p>
        </div>
        <label className="switch">
          <input
            type="checkbox"
            checked={readReceipts}
            onChange={(e) => setReadReceipts(e.target.checked)}
          />
          <span className="slider" />
        </label>
      </div>
      <div className="setting-row">
        <div className="setting-icon">
          <i className="fas fa-key" />
        </div>
        <div className="setting-info">
          <h4>Код-пароль и биометрия</h4>
          <p>Face ID</p>
        </div>
        <i className="fas fa-chevron-right" style={{ color: '#ccc' }} />
      </div>

      <div className="section-title">ОФОРМЛЕНИЕ</div>
      <div className="setting-row">
        <div className="setting-icon">
          <i className="fas fa-palette" />
        </div>
        <div className="setting-info">
          <h4>Тема</h4>
          <p>
            {themePref === 'auto'
              ? 'Авто — как в системе'
              : themePref === 'dark'
              ? 'Тёмная'
              : 'Светлая'}
          </p>
        </div>
      </div>
      <div className="layout-switch">
        <button
          type="button"
          className={themePref === 'light' ? 'active' : ''}
          onClick={() => setThemePref('light')}
        >
          <i className="fas fa-sun" />
          <span>Светлая</span>
        </button>
        <button
          type="button"
          className={themePref === 'dark' ? 'active' : ''}
          onClick={() => setThemePref('dark')}
        >
          <i className="fas fa-moon" />
          <span>Тёмная</span>
        </button>
        <button
          type="button"
          className={themePref === 'auto' ? 'active' : ''}
          onClick={() => setThemePref('auto')}
        >
          <i className="fas fa-magic" />
          <span>Авто</span>
        </button>
      </div>
      <div className="setting-row">
        <div className="setting-icon">
          <i className="fas fa-language" />
        </div>
        <div className="setting-info">
          <h4>Язык</h4>
          <p>Русский</p>
        </div>
        <i className="fas fa-chevron-right" style={{ color: '#ccc' }} />
      </div>

      <div className="section-title">УСТРОЙСТВО</div>
      <LayoutPicker />

      <button type="button" className="settings-logout" onClick={logout}>
        <i className="fas fa-sign-out-alt" /> Выйти из аккаунта
      </button>
    </>
  );
}