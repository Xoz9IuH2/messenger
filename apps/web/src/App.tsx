import { Navigate, NavLink, Route, Routes } from 'react-router-dom';
import type { User } from '@messenger/shared';
import { AuthContext } from './lib/auth-context';
import { ChatPage } from './pages/ChatPage';
import { CryptoPage } from './pages/CryptoPage';
import { AuthPage } from './pages/AuthPage';

interface AppProps {
  user: User | null;
  token: string | null;
  onAuthed: (token: string, user: User) => void;
  onLogout: () => void;
}

export function App({ user, token, onAuthed, onLogout }: AppProps) {
  if (!user || !token) {
    return (
      <Routes>
        <Route path="/login" element={<AuthPage mode="login" onAuthed={onAuthed} />} />
        <Route path="/register" element={<AuthPage mode="register" onAuthed={onAuthed} />} />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    );
  }

  return (
    <AuthContext.Provider value={{ user, token, logout: onLogout }}>
      <div className="shell">
        <aside className="sidebar">
          <div className="brand">Messenger</div>
          <nav className="nav">
            <NavLink to="/" end className={({ isActive }) => (isActive ? 'nav-link active' : 'nav-link')}>
              Чат
            </NavLink>
            <NavLink to="/crypto" className={({ isActive }) => (isActive ? 'nav-link active' : 'nav-link')}>
              Крипта
            </NavLink>
          </nav>
          <div className="sidebar-user">
            <span>{user.username}</span>
            <button type="button" className="ghost" onClick={onLogout}>
              Выйти
            </button>
          </div>
        </aside>
        <main className="content">
          <Routes>
            <Route path="/" element={<ChatPage />} />
            <Route path="/crypto" element={<CryptoPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </main>
      </div>
    </AuthContext.Provider>
  );
}
