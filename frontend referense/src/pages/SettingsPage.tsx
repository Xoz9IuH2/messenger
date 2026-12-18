import { APPS, getApp, type AppId } from '../apps';
import { Icon } from '../components/Icon';
import type { HubSettings, ThemeMode } from '../lib/useHubSettings';

interface SettingsPageProps {
  settings: HubSettings;
  visibleApps: AppId[];
  onToggle: (id: AppId) => void;
  onMove: (id: AppId, direction: -1 | 1) => void;
  onTheme: (theme: ThemeMode) => void;
  onReset: () => void;
}

export function SettingsPage({
  settings,
  visibleApps,
  onToggle,
  onMove,
  onTheme,
  onReset,
}: SettingsPageProps) {
  return (
    <div className="page settings-page">
      <div className="page-head">
        <div>
          <h2>Настройки</h2>
          <p className="muted">Нижнее меню и оформление приложения</p>
        </div>
      </div>

      <section className="settings-section">
        <div className="section-head">
          <h3>Нижнее меню</h3>
          <span className="pill subtle">{visibleApps.length} из {APPS.length}</span>
        </div>
        <p className="settings-hint">
          Выберите, какие приложения показывать в нижнем меню, и расположите их в
          нужном порядке — как в VK.
        </p>

        <div className="dock-preview">
          {visibleApps.map((id) => {
            const app = getApp(id);
            return (
              <span className="dock-preview-item" key={id}>
                <span className="dock-preview-icon" style={{ background: app.color }}>
                  <Icon name={app.icon} size={14} />
                </span>
                {app.short}
              </span>
            );
          })}
          <span className="dock-preview-item muted">Настройки</span>
        </div>

        <div className="settings-list">
          {settings.order.map((id, index) => {
            const app = getApp(id);
            const visible = !settings.hidden.includes(id);
            const canHide = !(visible && visibleApps.length === 1);
            return (
              <div className="settings-row" key={id}>
                <span className="settings-app-icon" style={{ background: app.color }}>
                  <Icon name={app.icon} size={18} />
                </span>
                <div className="settings-app-info">
                  <strong>{app.name}</strong>
                  <span className="muted">{app.description}</span>
                </div>
                <div className="settings-row-actions">
                  <button
                    type="button"
                    className="icon-button tiny"
                    disabled={index === 0}
                    onClick={() => onMove(id, -1)}
                    title="Выше"
                  >
                    <Icon name="chevron-up" size={16} />
                  </button>
                  <button
                    type="button"
                    className="icon-button tiny"
                    disabled={index === settings.order.length - 1}
                    onClick={() => onMove(id, 1)}
                    title="Ниже"
                  >
                    <Icon name="chevron-down" size={16} />
                  </button>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={visible}
                    className={`switch ${visible ? 'on' : ''}`}
                    disabled={!canHide}
                    onClick={() => onToggle(id)}
                    title={canHide ? 'Показывать в меню' : 'Хотя бы одно приложение должно остаться'}
                  >
                    <span />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <section className="settings-section">
        <div className="section-head">
          <h3>Оформление</h3>
        </div>
        <div className="segmented wide">
          <button
            type="button"
            className={settings.theme === 'light' ? 'active' : ''}
            onClick={() => onTheme('light')}
          >
            Светлая
          </button>
          <button
            type="button"
            className={settings.theme === 'dark' ? 'active' : ''}
            onClick={() => onTheme('dark')}
          >
            Тёмная
          </button>
        </div>
      </section>

      <section className="settings-section">
        <div className="section-head">
          <h3>Сброс</h3>
        </div>
        <p className="settings-hint">
          Вернуть стандартный набор приложений и их порядок в нижнем меню.
        </p>
        <button type="button" className="secondary-button" onClick={onReset}>
          Сбросить настройки меню
        </button>
      </section>

      <section className="settings-section about">
        <div className="about-badge">
          <Icon name="settings" size={20} />
        </div>
        <div>
          <strong>Aurora One</strong>
          <p className="muted">Корпоративная оболочка · версия 0.2.0</p>
          <p className="muted">Приложения: {APPS.map((app) => app.name).join(', ')}</p>
        </div>
      </section>
    </div>
  );
}
