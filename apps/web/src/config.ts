export const API_URL = import.meta.env.VITE_API_URL ||
  (window.location.protocol === 'file:' ? 'http://127.0.0.1:3000' : '');
