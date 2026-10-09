import { useState } from 'react';
import { useChats } from '../lib/chats-context';
import { MobileChatsView } from '../views/mobile/MobileChatsView';
import { MobileChatRoom } from '../views/mobile/MobileChatRoom';
import { MobileUsersView } from '../views/mobile/MobileUsersView';
import { MobileWalletView } from '../views/mobile/MobileWalletView';
import { MobileCryptoView } from '../views/mobile/MobileCryptoView';
import { MobileProfileView } from '../views/mobile/MobileProfileView';
import { MobileSettingsView } from '../views/mobile/MobileSettingsView';

export type MobileView =
  | 'wallet'
  | 'crypto'
  | 'chats'
  | 'users'
  | 'profile'
  | 'settings';

export function MobileApp() {
  const [view, setView] = useState<MobileView>('chats');
  const { activeRoom, setActiveRoom } = useChats();

  // Если открыт чат — показываем его как отдельный экран
  if (activeRoom) {
    return (
      <MobileChatRoom
        room={activeRoom}
        onBack={() => setActiveRoom(null)}
      />
    );
  }

  return (
    <div className="mobile-app">
      <div className="mobile-screen">
        {view === 'wallet' && <MobileWalletView />}
        {view === 'crypto' && <MobileCryptoView />}
        {view === 'chats' && <MobileChatsView />}
        {view === 'users' && <MobileUsersView />}
        {view === 'profile' && (
          <MobileProfileView onOpenSettings={() => setView('settings')} />
        )}
        {view === 'settings' && (
          <MobileSettingsView onBack={() => setView('profile')} />
        )}
      </div>

      {/* Скрываем нижнюю навигацию при открытом чате — уже вернулись выше */}
      {view !== 'settings' && (
        <nav className="mobile-nav">
          <MobileNavItem
            id="chats"
            icon="fa-comment-dots"
            label="Чаты"
            current={view}
            onSelect={setView}
          />
          <MobileNavItem
            id="users"
            icon="fa-user-friends"
            label="Пользователи"
            current={view}
            onSelect={setView}
          />
          <MobileNavItem
            id="wallet"
            icon="fa-wallet"
            label="Кошелёк"
            current={view}
            onSelect={setView}
          />
          <MobileNavItem
            id="crypto"
            icon="fa-chart-line"
            label="Крипта"
            current={view}
            onSelect={setView}
          />
          <MobileNavItem
            id="profile"
            icon="fa-user"
            label="Профиль"
            current={view}
            onSelect={setView}
          />
        </nav>
      )}
    </div>
  );
}

function MobileNavItem({
  id,
  icon,
  label,
  current,
  onSelect,
}: {
  id: MobileView;
  icon: string;
  label: string;
  current: MobileView;
  onSelect: (v: MobileView) => void;
}) {
  return (
    <button
      type="button"
      className={current === id ? 'active' : ''}
      onClick={() => onSelect(id)}
    >
      <i className={`fas ${icon}`} />
      <span>{label}</span>
    </button>
  );
}