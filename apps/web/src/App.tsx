import { useEffect } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import type { User } from '@messenger/shared';
import { AuthContext } from './lib/auth-context';
import { ChatsProvider } from './lib/chats-context';
import { PresenceProvider } from './lib/presence-context';
import { LayoutProvider, useLayout } from './lib/layout-context';
import { ThemeProvider } from './lib/theme-context';
import { setUnauthorizedHandler } from './lib/api';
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
  onUpdateUser: (patch: Partial<User>) => void;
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
    connectSocket(token);
    return () => {
      disconnectSocket();
    };
  }, [token]);

  return <>{children}</>;
}

export function App({ user, token, onAuthed, onLogout, onUpdateUser }: AppProps) {
  const location = useLocation();

  // Протух токен (любой запрос вернул 401) — разлогиниваем, AuthContext
  // и маршруты сами перекинут на экран входа.
  useEffect(() => {
    setUnauthorizedHandler(onLogout);
    return () => setUnauthorizedHandler(null);
  }, [onLogout]);

  // Страница сброса пароля публичная: её открывают по ссылке из письма, в том
  // числе когда в браузере ещё лежит старый (уже отозванный сервером) токен.
  if (location.pathname === '/reset-password') {
    return (
      <ThemeProvider>
        <ResetPasswordPage onDone={onLogout} />
      </ThemeProvider>
    );
  }

  return (
    <ThemeProvider>
      {!user || !token ? (
        <Routes>
          <Route
            path="/login"
            element={<AuthPage mode="login" onAuthed={onAuthed} />}
          />
          <Route
            path="/register"
            element={<AuthPage mode="register" onAuthed={onAuthed} />}
          />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="*" element={<Navigate to="/login" replace />} />
        </Routes>
      ) : (
        <AuthContext.Provider
          value={{ user, token, logout: onLogout, updateUser: onUpdateUser }}
        >
          <SocketScope token={token}>
            <LayoutProvider>
              <PresenceProvider>
                <ChatsProvider>
                  <Shell />
                </ChatsProvider>
              </PresenceProvider>
            </LayoutProvider>
          </SocketScope>
        </AuthContext.Provider>
      )}
    </ThemeProvider>
  );
}