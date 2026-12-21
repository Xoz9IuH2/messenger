import { StrictMode, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, HashRouter } from 'react-router-dom';
import type { User } from '@messenger/shared';
import { App } from './App';
import { saveSession, clearSession, getToken, getUser } from './lib/session';
import './index.css';

const root = document.getElementById('root');
const Router = window.location.protocol === 'file:' ? HashRouter : BrowserRouter;
if (!root) {
  throw new Error('root element not found');
}

function Root() {
  const [token, setToken] = useState<string | null>(getToken);
  const [user, setUser] = useState<User | null>(getUser);

  function handleAuthed(nextToken: string, nextUser: User) {
    setToken(nextToken);
    setUser(nextUser);
  }

  function handleLogout() {
    clearSession();
    setToken(null);
    setUser(null);
  }

  function handleUpdateUser(patch: Partial<User>) {
    setUser((prev) => {
      if (!prev) return prev;
      const next = { ...prev, ...patch };
      const currentToken = getToken();
      if (currentToken) saveSession(currentToken, next);
      return next;
    });
  }

  return (
    <Router>
      <App
        user={user}
        token={token}
        onAuthed={handleAuthed}
        onLogout={handleLogout}
        onUpdateUser={handleUpdateUser}
      />
    </Router>
  );
}

createRoot(root).render(
  <StrictMode>
    <Root />
  </StrictMode>,
);
