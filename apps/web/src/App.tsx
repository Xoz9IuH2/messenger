import { NavLink, Route, Routes } from 'react-router-dom';
import { ChatPage } from './pages/ChatPage';
import { CryptoPage } from './pages/CryptoPage';

export function App() {
  return (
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
      </aside>
      <main className="content">
        <Routes>
          <Route path="/" element={<ChatPage />} />
          <Route path="/crypto" element={<CryptoPage />} />
        </Routes>
      </main>
    </div>
  );
}
