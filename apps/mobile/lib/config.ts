// apps/mobile/lib/config.ts
import Constants from 'expo-constants';
import { Platform } from 'react-native';

// В dev-режиме Expo отдаёт hostUri вида "192.168.1.42:8081".
// Берём из него IP — телефон в той же сети сможет обратиться к бэкенду на этом IP.
const getDevHost = (): string => {
  const hostUri = Constants.expoConfig?.hostUri;
  if (hostUri) {
    return hostUri.split(':')[0];
  }
  return 'localhost';
};

const DEV_HOST = getDevHost();

const DEV_API_URL =
  Platform.OS === 'web'
    ? 'http://localhost:3000'
    : `http://${DEV_HOST}:3000`;

// Прод-адрес по умолчанию. Можно переопределить переменной окружения
// EXPO_PUBLIC_API_URL (например, при сборке под свой домен) — код менять не нужно.
const PROD_API_URL =
  process.env.EXPO_PUBLIC_API_URL ?? 'https://messenger.01-service.ru';

// В dev тоже можно указать свой адрес через EXPO_PUBLIC_API_URL, иначе берём хост Expo.
const ENV_API_URL = process.env.EXPO_PUBLIC_API_URL;

export const API_URL = ENV_API_URL ?? (__DEV__ ? DEV_API_URL : PROD_API_URL);

// http -> ws, https -> wss
export const WS_URL = API_URL.replace(/^http/, 'ws');

// Ссылка для приглашений (необязательно). Задаётся при сборке:
// EXPO_PUBLIC_INVITE_URL=https://... Если не задана — приглашение без ссылки.
export const INVITE_URL = process.env.EXPO_PUBLIC_INVITE_URL ?? '';