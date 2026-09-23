import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

const TOKEN_KEY = 'messenger.accessToken';
const USER_KEY = 'messenger.user';

// --- Внутренние хелперы: работают по-разному на вебе и на мобилке ---

async function setItem(key: string, value: string) {
  if (Platform.OS === 'web') {
    try {
      window.localStorage.setItem(key, value);
    } catch (e) {
      console.warn('[storage] web setItem failed', e);
    }
    return;
  }
  await SecureStore.setItemAsync(key, value);
}

async function getItem(key: string): Promise<string | null> {
  if (Platform.OS === 'web') {
    try {
      return window.localStorage.getItem(key);
    } catch (e) {
      console.warn('[storage] web getItem failed', e);
      return null;
    }
  }
  return SecureStore.getItemAsync(key);
}

async function deleteItem(key: string) {
  if (Platform.OS === 'web') {
    try {
      window.localStorage.removeItem(key);
    } catch (e) {
      console.warn('[storage] web removeItem failed', e);
    }
    return;
  }
  await SecureStore.deleteItemAsync(key);
}

// --- Публичный API ---

export async function saveToken(token: string) {
  await setItem(TOKEN_KEY, token);
}

export async function getToken(): Promise<string | null> {
  return getItem(TOKEN_KEY);
}

export async function removeToken() {
  await deleteItem(TOKEN_KEY);
  await deleteItem(USER_KEY);
}

export async function saveUser(user: unknown) {
  await setItem(USER_KEY, JSON.stringify(user));
}

export async function getUser<T>(): Promise<T | null> {
  const raw = await getItem(USER_KEY);
  return raw ? (JSON.parse(raw) as T) : null;
}