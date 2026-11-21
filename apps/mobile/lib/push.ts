import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import { apiRequest } from './api';

/**
 * Push-уведомления Android.
 *
 * Контракт сервера (см. push-tokens.controller):
 *   POST   /push-tokens  { token, platform: 'android' | 'ios' }  -> 204
 *   DELETE /push-tokens  { token }                               -> 204
 *
 * Токен, который ждёт сервер, — это нативный FCM/APNs-токен
 * (`getDevicePushTokenAsync`), а не Expo-токен: бэкенд отправляет через FCM HTTP v1.
 */

const PUSH_TOKEN_KEY = 'messenger.pushToken';

/** Идентификатор канала; совпадает с app.json → expo-notifications.defaultChannel. */
export const MESSAGES_CHANNEL_ID = 'messages';

/**
 * Единый обработчик входящих уведомлений.
 *
 * На переднем плане баннер и звук не показываем: сообщение и так видно в
 * открытом приложении, а звук играет `useNotificationSound` по сокету.
 * Иначе пользователь получил бы двойной звук и лишний баннер.
 */
export function configureNotifications(): void {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: false,
      shouldShowList: false,
      shouldPlaySound: false,
      shouldSetBadge: false,
    }),
  });
}

/** На Android канал обязан существовать до запроса токена (иначе нет промпта 13+). */
async function ensureAndroidChannel(): Promise<void> {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync(MESSAGES_CHANNEL_ID, {
    name: 'Сообщения',
    importance: Notifications.AndroidImportance.HIGH,
    vibrationPattern: [0, 250, 250, 250],
    lightColor: '#7c3aed',
    sound: 'default',
  });
}

async function savePushToken(token: string): Promise<void> {
  await AsyncStorage.setItem(PUSH_TOKEN_KEY, token);
}

export async function getStoredPushToken(): Promise<string | null> {
  return AsyncStorage.getItem(PUSH_TOKEN_KEY);
}

async function clearStoredPushToken(): Promise<void> {
  await AsyncStorage.removeItem(PUSH_TOKEN_KEY);
}

/**
 * Регистрирует устройство на сервере.
 *
 * Порядок важен: канал -> разрешение -> токен. Отказ в разрешении не ломает
 * приложение — просто работаем без пушей и возвращаем false.
 */
export async function registerForPush(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  if (!Device.isDevice) return false;

  await ensureAndroidChannel();

  const current = await Notifications.getPermissionsAsync();
  let granted = current.granted;
  if (!granted) {
    granted = (await Notifications.requestPermissionsAsync()).granted;
  }
  if (!granted) {
    return false;
  }

  const device = await Notifications.getDevicePushTokenAsync();
  const token = typeof device.data === 'string' ? device.data : '';
  if (!token) return false;

  const platform = device.type === 'ios' ? 'ios' : 'android';
  await apiRequest<void>('/push-tokens', {
    method: 'POST',
    body: { token, platform },
  });
  await savePushToken(token);
  return true;
}

/**
 * Снимает токен на сервере и чистит локальный кэш.
 * Обязательно при логауте: иначе следующий владелец телефона получит чужие пуши.
 */
export async function unregisterForPush(): Promise<void> {
  const token = await getStoredPushToken();
  if (!token) return;
  try {
    await apiRequest<void>('/push-tokens', {
      method: 'DELETE',
      body: { token },
    });
  } catch {
    // Логаут не должен падать из-за сети — локальный токен всё равно чистим.
  }
  await clearStoredPushToken();
}
