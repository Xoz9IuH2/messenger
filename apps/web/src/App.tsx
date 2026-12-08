import { useEffect } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import type { User } from '@messenger/shared';
import { AuthContext } from './lib/auth-context';
import { ChatsProvider } from './lib/chats-context';
import { LayoutProvider, useLayout } from './lib/layout-context';
import { ThemeProvider } from './lib/theme-context';
import { connectSocket, disconnectSocket } from './lib/socket';
import { DesktopApp } from './pages/DesktopApp';
import { MobileApp } from './pages/MobileApp';
import { AuthPage } from './pages/AuthPage';
import { ForgotPasswordPage } from './pages/ForgotPasswordPage';
import { ResetPasswordPage } from './pages/ResetPasswordPage';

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

function SocketScope({
  token,
  children,
}: {
  token: string;
  children: React.ReactNode;
}) {
  useEffect(() => {
    console.log('[SocketScope] connecting socket');
    connectSocket(token);
    return () => {
      console.log('[SocketScope] disconnecting socket');
      disconnectSocket();
    };
  }, [token]);

  return <>{children}</>;
}

export function App({ user, token, onAuthed, onLogout }: AppProps) {
  if (!user) {
    return (
      <Routes>
        <Route path="/login" element={<AuthPage mode="login" onAuthed={onAuthed} />} />
        <Route path="/register" element={<AuthPage mode="register" onAuthed={onAuthed} />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    );
  }

  return (
    <ThemeProvider>
      <AuthContext.Provider value={{ user, token: token!, logout: onLogout }}>
        <LayoutProvider>
          <ChatsProvider>
            <SocketScope token={token!}>
              <Shell />
            </SocketScope>
          </ChatsProvider>
        </LayoutProvider>
      </AuthContext.Provider>
    </ThemeProvider>
  );
}
