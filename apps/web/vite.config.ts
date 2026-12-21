import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = dirname(fileURLToPath(import.meta.url));

// Куда проксировать /auth, /rooms, /socket.io в dev-режиме.
// По умолчанию — прод (так работала демка), локально перекрыть:
//   VITE_API_TARGET=http://127.0.0.1:3000 pnpm --filter @messenger/web dev
const API_TARGET = process.env.VITE_API_TARGET ?? 'http://185.65.200.135:8080';

export default defineConfig({
  base: './',
  plugins: [react()],
  resolve: {
    alias: {
      '@messenger/shared': resolve(rootDir, '../../packages/shared/src/index.ts'),
    },
  },
  server: {
    host: '127.0.0.1',
    port: 5173,
    strictPort: true,
    proxy: {
      '/auth': { target: API_TARGET, changeOrigin: true },
      '/attachments': { target: API_TARGET, changeOrigin: true },
      '/uploads': { target: API_TARGET, changeOrigin: true },
      '/rooms': { target: API_TARGET, changeOrigin: true },
      '/users': { target: API_TARGET, changeOrigin: true },
      '/crypto': { target: API_TARGET, changeOrigin: true },
      '/health': { target: API_TARGET, changeOrigin: true },
      '/socket.io': {
        target: API_TARGET,
        changeOrigin: true,
        ws: true,
      },
    },
  },
});