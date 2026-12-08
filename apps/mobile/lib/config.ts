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

// TODO: заменить на реальный домен перед релизом
const PROD_API_URL = 'https://api.example.com';

export const API_URL = __DEV__ ? DEV_API_URL : PROD_API_URL;

// http -> ws, https -> wss
export const WS_URL = API_URL.replace(/^http/, 'ws');