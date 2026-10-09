import { Navigate, Route, Routes } from 'react-router-dom';
import type { User } from '@messenger/shared';
import { AuthContext } from './lib/auth-context';
import { ChatsProvider } from './lib/chats-context';
import { LayoutProvider, useLayout } from './lib/layout-context';
import { DesktopApp } from './pages/DesktopApp';
import { MobileApp } from './pages/MobileApp';
import { AuthPage } from './pages/AuthPage';

interface AppProps {
  user: User | null;
  token: string | null;
  onAuthed: (token: string, user: User) => void;
  onLogout: () => void;
}

function Shell() {
  const { isDesktop } = useLayout();
  return isDesktop ? <DesktopApp /> : <MobileApp />;
}

export function App({ user, token, onAuthed, onLogout }: AppProps) {
  if (!user || !token) {
    return (
      <Routes>
        <Route
          path="/login"
          element={<AuthPage mode="login" onAuthed={onAuthed} />}
        />
        <Route
          path="/register"
          element={<AuthPage mode="register" onAuthed={onAuthed} />}
        />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    );
  }

  return (
    <AuthContext.Provider value={{ user, token, logout: onLogout }}>
      <LayoutProvider>
        <ChatsProvider>
          <Shell/>
        </ChatsProvider>
      </LayoutProvider>
    </AuthContext.Provider>
  );
}