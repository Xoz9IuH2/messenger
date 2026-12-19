import { useEffect, useState } from 'react';
import type { CSSProperties } from 'react';
import { getApp, type AppId } from './apps';
import { Icon } from './components/Icon';
import { ChannelsPage } from './pages/ChannelsPage';
import { CryptoPage } from './pages/CryptoPage';
import { GroupsPage } from './pages/GroupsPage';
import { MarketPage } from './pages/MarketPage';
import { MessengerPage } from './pages/MessengerPage';
import { SettingsPage } from './pages/SettingsPage';
import { useHubSettings } from './lib/useHubSettings';

type View = AppId | 'settings';

export default function App() {
  const { settings, visibleApps, toggleApp, moveApp, reset, setTheme } = useHubSettings();
  const [view, setView] = useState<View>('market');
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    if (view !== 'settings' && !visibleApps.includes(view)) {
      setView(visibleApps[0] ?? 'settings');
    }
  }, [view, visibleApps]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 2600);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const openApp = (id: AppId) => {
    if (!visibleApps.includes(id)) {
      setToast('Это приложение скрыто в нижнем меню. Включите его в настройках.');
      return;
    }
    setView(id);
  };

  const current = view === 'settings' ? null : getApp(view);

  return (
    <div className={`hub-shell ${view === 'messenger' ? 'is-iframe' : ''}`}>
      <header className="app-header">
        <div className="brand">
          <span className="brand-mark">A</span>
          <div className="brand-text">
            <strong>Aurora One</strong>
            <span>корпоративные сервисы</span>
          </div>
        </div>
        <div className="header-right">
          <span className="header-app">{current ? current.name : 'Настройки'}</span>
          <span className="avatar" title="Назар Брагин">НБ</span>
        </div>
      </header>

      <main className="app-content">
        {view === 'messenger' ? (
          <MessengerPage url={getApp('messenger').url ?? 'http://127.0.0.1:5173'} />
        ) : null}
        {view === 'market' ? <MarketPage onOpenMessenger={() => openApp('messenger')} /> : null}
        {view === 'crypto' ? <CryptoPage /> : null}
        {view === 'channels' ? <ChannelsPage /> : null}
        {view === 'groups' ? <GroupsPage /> : null}
        {view === 'settings' ? (
          <SettingsPage
            settings={settings}
            visibleApps={visibleApps}
            onToggle={toggleApp}
            onMove={moveApp}
            onTheme={setTheme}
            onReset={reset}
          />
        ) : null}
      </main>

      <nav className="dock" aria-label="Нижнее меню">
        {visibleApps.map((id) => {
          const app = getApp(id);
          const active = view === id;
          return (
            <button
              key={id}
              type="button"
              className={`dock-item ${active ? 'active' : ''}`}
              onClick={() => setView(id)}
              style={active ? ({ '--accent-app': app.color } as CSSProperties) : undefined}
            >
              <span className="dock-icon" style={{ color: active ? app.color : undefined }}>
                <Icon name={app.icon} size={22} />
              </span>
              <span className="dock-label">{app.short}</span>
            </button>
          );
        })}
        <button
          type="button"
          className={`dock-item ${view === 'settings' ? 'active' : ''}`}
          onClick={() => setView('settings')}
        >
          <span className="dock-icon">
            <Icon name="settings" size={22} />
          </span>
          <span className="dock-label">Настройки</span>
        </button>
      </nav>

      {toast ? <div className="toast">{toast}</div> : null}
    </div>
  );
}
