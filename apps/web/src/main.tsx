import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, HashRouter } from 'react-router-dom';
import { App } from './App';
import './index.css';

const root = document.getElementById('root');
const Router = window.location.protocol === 'file:' ? HashRouter : BrowserRouter;
if (!root) {
  throw new Error('root element not found');
}

createRoot(root).render(
  <StrictMode>
    <Router>
      <App />
    </Router>
  </StrictMode>,
);
