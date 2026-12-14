import Constants from 'expo-constants';
import { useCallback, useEffect, useState } from 'react';
import * as Updates from 'expo-updates';

/**
 * Обновления «по воздуху», как в Telegram.
 *
 * Два разных механизма, их важно не путать:
 *   1. OTA-обновление (expo-updates) — новый JS-код без переустановки APK.
 *      Работает, пока не менялся нативный код и runtimeVersion.
 *   2. Новая сборка APK — когда менялись нативные модули.
 *      Её OTA не привезёт, нужно скачать и поставить APK заново.
 *
 * Хук проверяет первое: есть ли новая JS-версия на сервере Expo.
 */

export type UpdateStatus =
  | { kind: 'idle' }
  | { kind: 'checking' }
  | { kind: 'available'; description?: string }
  | { kind: 'downloading' }
  | { kind: 'ready' }
  | { kind: 'up-to-date' }
  | { kind: 'error'; message: string };

export interface UseAppUpdates {
  status: UpdateStatus;
  /** Проверить наличие обновления (без загрузки). */
  check: () => Promise<void>;
  /** Скачать найденное обновление. */
  download: () => Promise<void>;
  /** Применить скачанное и перезапустить приложение. */
  reload: () => Promise<void>;
  /** Текущая версия приложения и runtime. */
  currentVersion: string | null;
  runtimeVersion: string | null;
  /** true в Expo Go и dev-сборках — там обновления не работают. */
  isUnsupported: boolean;
}

export function useAppUpdates(): UseAppUpdates {
  const [status, setStatus] = useState<UpdateStatus>({ kind: 'idle' });

  const isUnsupported = !Updates.isEnabled;

  useEffect(() => {
    // Первичная проверка при открытии экрана не нужна:
    // пользователь сам нажимает «Проверить».
    if (isUnsupported) return;
  }, [isUnsupported]);

  const check = useCallback(async () => {
    if (isUnsupported) {
      setStatus({
        kind: 'error',
        message: 'Обновления работают только в установленном приложении',
      });
      return;
    }
    setStatus({ kind: 'checking' });
    try {
      const result = await Updates.checkForUpdateAsync();
      if (result.isAvailable) {
        const manifest = result.manifest as { extra?: Record<string, unknown> } | null;
        setStatus({
          kind: 'available',
          description: manifest?.extra?.updateDescription as string | undefined,
        });
      } else {
        setStatus({ kind: 'up-to-date' });
      }
    } catch (e) {
      setStatus({
        kind: 'error',
        message: e instanceof Error ? e.message : 'Не удалось проверить',
      });
    }
  }, [isUnsupported]);

  const download = useCallback(async () => {
    setStatus({ kind: 'downloading' });
    try {
      const result = await Updates.fetchUpdateAsync();
      if (result.isNew) {
        setStatus({ kind: 'ready' });
      } else {
        setStatus({ kind: 'up-to-date' });
      }
    } catch (e) {
      setStatus({
        kind: 'error',
        message: e instanceof Error ? e.message : 'Не удалось скачать',
      });
    }
  }, []);

  const reload = useCallback(async () => {
    await Updates.reloadAsync();
  }, []);

  return {
    status,
    check,
    download,
    reload,
    currentVersion: Constants.expoConfig?.version ?? null,
    runtimeVersion: Updates.runtimeVersion ?? null,
    isUnsupported,
  };
}
