import { useEffect, useState } from 'react';
import { useAuth } from '../lib/auth-context';
import { useChats } from '../lib/chats-context';
import { connectSocket, disconnectSocket } from '../lib/socket';
import { WalletView } from '../views/WalletView';
import { CryptoPage } from './CryptoPage';
import { ChatsListView } from '../views/ChatsListView';
import { UsersView } from '../views/UsersView';
import { ProfileView } from '../views/ProfileView';
import { SettingsView } from '../views/SettingsView';
import { ChatView } from '../views/ChatView';
import { toInitials } from '../lib/format';
import { useGlobalChatEvents } from '../hooks/useGlobalChatEvents';


export type ViewId =
  | 'wallet'
  | 'crypto'
  | 'chats'
  | 'users'
  | 'profile'
  | 'settings';

interface ViewDef {
  id: ViewId;
  label: string;
  icon: string;
}

const VIEWS: ViewDef[] = [
  { id: 'wallet', label: 'Кошелёк', icon: 'fa-wallet' },
  { id: 'crypto', label: 'Крипта', icon: 'fa-chart-line' },
  { id: 'chats', label: 'Чаты', icon: 'fa-comment-dots' },
  { id: 'users', label: 'Пользователи', icon: 'fa-user-friends' },
  { id: 'profile', label: 'Профиль', icon: 'fa-user' },
  { id: 'settings', label: 'Настройки', icon: 'fa-cog' },
  
];

export function DesktopApp() {
  const { user, token, logout } = useAuth();
  const [view, setView] = useState<ViewId>('wallet');
  const { activeRoom } = useChats();
  

  useEffect(() => {
    connectSocket(token);
    return () => {
      disconnectSocket();
    };
  }, [token]);

    useGlobalChatEvents();


  

  const initials = toInitials(user.username);

  return (
    <div className="desktop-app">
      <aside className="desktop-sidebar">
        <div className="sidebar-logo">
          <i className="fas fa-bolt" />
          Aurora
        </div>

        <nav className="sidebar-nav">
          {VIEWS.map((v) => (
            <button
              key={v.id}
              type="button"
              className={`sidebar-item ${view === v.id ? 'active' : ''}`}
              onClick={() => setView(v.id)}
            >
              <i className={`fas ${v.icon}`} />
              <span>{v.label}</span>
              {v.id === 'chats' && activeRoom ? null : null}
            </button>
          ))}
        </nav>

        <div className="sidebar-footer">
          <div className="user-mini">
            <div className="avatar-mini">{initials}</div>
            <div className="user-mini-info">
              <h4>@{user.username}</h4>
              <p>в сети</p>
            </div>
          </div>
          <button
            type="button"
            className="btn-logout-sidebar"
            onClick={logout}
          >
            <i className="fas fa-sign-out-alt" />
            <span>Выйти</span>
          </button>
        </div>
      </aside>

      <section className="desktop-content">
        {view === 'wallet' && <WalletView />}
        {view === 'crypto' && <CryptoPage />}
        {view === 'chats' && <ChatsListView />}
        {view === 'users' && <UsersView />}
        {view === 'profile' && (
          <ProfileView onOpenSettings={() => setView('settings')} />
        )}
        {view === 'settings' && <SettingsView />}
      </section>

      <section className="desktop-chat">
        <ChatView />
      </section>
    </div>
  );
}