import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Contacts from 'expo-contacts';
import * as Crypto from 'expo-crypto';
import {
  compareNames,
  contactHashInput,
  type AuthUser,
  type UserPreview,
} from '@messenger/shared';
import { apiRequest } from '../lib/api';
import { getUser } from '../lib/auth-storage';
import { errorMessage } from '../lib/error-message';
import { fetchServerContacts, syncContactsToServer } from '../lib/contacts-api';
import { matchContacts } from '../lib/contact-match';

/**
 * Контакты из телефонной книги.
 *
 * Показываем всю книгу, а не только тех, кто уже в приложении: тех, кого нашли
 * сервером, кладём в «уже в Aurora», остальных — в «можно пригласить».
 *
 * Приватность: в сеть уходят только sha256-хэши (`contactHashInput`), открытые
 * номера не отправляются и не логируются. Имена и номера «приглашаемых» лежат
 * только на устройстве (в кэше) — в вебе телефонной книги нет, поэтому там
 * будут только те, кого нашли.
 */

export type PermissionState = 'unknown' | 'granted' | 'denied';

export interface ImportProgress {
  done: number;
  total: number;
}

/** Диагностика: помогает понять, почему «никого не нашли». */
export interface ImportStats {
  /** Сколько телефонов всего в книге. */
  scanned: number;
  /** Сколько уникальных валидных хэшей ушло на сервер. */
  unique: number;
  /** Сколько знакомых нашлось в приложении. */
  registered: number;
  /** Уперлись в предохранитель запросов — результат может быть неполным. */
  truncated: boolean;
}

/** Контакт, которого нет в приложении — можно пригласить. */
export interface InvitableContact {
  id: string;
  name: string;
  phone: string;
}

export interface ContactImportState {
  permission: PermissionState;
  importing: boolean;
  progress: ImportProgress | null;
  /** Знакомые, которые уже в приложении. */
  registered: UserPreview[];
  /** Остальные контакты — их можно пригласить. */
  invitable: InvitableContact[];
  stats: ImportStats | null;
  error: string | null;
  /** Сервер просит задать свой номер — показываем ввод. */
  needsPhone: boolean;
  requestAccess: () => Promise<void>;
  startImport: () => Promise<void>;
  setMyPhone: (phone: string) => Promise<void>;
}

/** Пачка не больше лимита сервера: 1000 хэшей за запрос. */
const CACHE_KEY_PREFIX = 'messenger.contacts.v2.';

const cacheKey = (userId: string) => `${CACHE_KEY_PREFIX}${userId}`;

interface ContactsCache {
  registered: UserPreview[];
  invitable: InvitableContact[];
}

interface PhoneEntry {
  id: string;
  name: string;
  phone: string;
}

/** Объединяет два списка людей по id без дублей. */
function mergeUsers(a: UserPreview[], b: UserPreview[]): UserPreview[] {
  const map = new Map<string, UserPreview>();
  for (const user of [...a, ...b]) map.set(user.id, user);
  return [...map.values()];
}

/** Сначала по имени, потом по id — чтобы порядок был стабильным. */
function sortUsers(users: UserPreview[]): UserPreview[] {
  return [...users].sort(
    (a, b) => compareNames(a.username, b.username) || a.id.localeCompare(b.id),
  );
}

function sortInvitable(items: InvitableContact[]): InvitableContact[] {
  return [...items].sort(
    (a, b) => compareNames(a.name, b.name) || a.id.localeCompare(b.id),
  );
}

/** sha256 от строки протокола. Открытый номер нигде не сохраняем. */
async function hashPhone(raw: string): Promise<string | null> {
  try {
    const hash = await Crypto.digestStringAsync(
      Crypto.CryptoDigestAlgorithm.SHA256,
      contactHashInput(raw),
    );
    return hash.toLowerCase();
  } catch {
    // Мусор в телефонной книге пропускаем молча.
    return null;
  }
}

/** Читает книгу: по одной записи на каждый непустой телефон. */
async function readPhoneBook(): Promise<PhoneEntry[]> {
  const details = await Contacts.Contact.getAllDetails([
    Contacts.ContactField.GIVEN_NAME,
    Contacts.ContactField.FAMILY_NAME,
    Contacts.ContactField.PHONES,
  ]);

  const entries: PhoneEntry[] = [];
  for (const contact of details) {
    const name =
      [contact.givenName, contact.familyName].filter(Boolean).join(' ').trim() ||
      '';
    const phones = contact.phones ?? [];
    for (let i = 0; i < phones.length; i += 1) {
      const phone = (phones[i]?.number ?? '').trim();
      if (!phone) continue;
      entries.push({
        id: `${contact.id}:${i}`,
        name: name || phone,
        phone,
      });
    }
  }
  return entries;
}

export function useContactImport(): ContactImportState {
  const [permission, setPermission] = useState<PermissionState>('unknown');
  const [importing, setImporting] = useState(false);
  const [progress, setProgress] = useState<ImportProgress | null>(null);
  const [registered, setRegistered] = useState<UserPreview[]>([]);
  const [invitable, setInvitable] = useState<InvitableContact[]>([]);
  const [stats, setStats] = useState<ImportStats | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [needsPhone, setNeedsPhone] = useState(false);

  /** Ссылка на startImport: нужна внутри setMyPhone без циклической зависимости. */
  const startImportRef = useRef<(() => Promise<void>) | null>(null);

  const userIdRef = useRef<string | null>(null);

  useEffect(() => {
    let mounted = true;
    void (async () => {
      const me = await getUser<AuthUser>();
      const userId = me?.id ?? null;
      userIdRef.current = userId;

      // На вебе телефонной книги нет — фича только для мобильного.
      if (Platform.OS === 'web') {
        if (mounted) setPermission('denied');
        return;
      }

      // Кэш прошлого импорта — показываем сразу.
      let cached: ContactsCache = { registered: [], invitable: [] };
      if (userId) {
        try {
          const raw = await AsyncStorage.getItem(cacheKey(userId));
          if (raw) cached = JSON.parse(raw) as ContactsCache;
        } catch {
          // Битый кэш не критичен.
        }
      }
      if (mounted && cached.registered.length > 0) {
        setRegistered(sortUsers(cached.registered));
      }
      if (mounted && cached.invitable.length > 0) {
        setInvitable(sortInvitable(cached.invitable));
      }

      // Контакты, сохранённые за аккаунтом на сервере (для веба и др. устройств).
      const remote = await fetchServerContacts();
      if (mounted && remote && remote.length > 0) {
        setRegistered((prev) => sortUsers(mergeUsers(prev, remote)));
      }

      try {
        const current = await Contacts.getPermissionsAsync();
        if (mounted) setPermission(current.granted ? 'granted' : 'denied');
      } catch {
        if (mounted) setPermission('denied');
      }
    })();

    return () => {
      mounted = false;
    };
  }, []);

  const requestAccess = useCallback(async () => {
    if (Platform.OS === 'web') return;
    try {
      const res = await Contacts.requestPermissionsAsync();
      setPermission(res.granted ? 'granted' : 'denied');
    } catch (e: unknown) {
      setError(errorMessage(e, 'Не удалось запросить доступ к контактам'));
    }
  }, []);

  const startImport = useCallback(async () => {
    if (Platform.OS === 'web') {
      setError('Импорт контактов доступен только в мобильном приложении');
      return;
    }
    setError(null);
    setNeedsPhone(false);
    setImporting(true);
    setProgress(null);
    setStats(null);
    try {
      let granted = permission === 'granted';
      if (!granted) {
        const res = await Contacts.requestPermissionsAsync();
        granted = res.granted;
        setPermission(granted ? 'granted' : 'denied');
      }
      if (!granted) {
        setError('Разрешите доступ к контактам');
        return;
      }

      // Без своего номера сервер не сможет сопоставить контакты:
      // показываем форму ввода вместо непонятной ошибки.
      const me = await apiRequest<{ id: string; username: string; phoneHash?: string | null }>(
        '/users/me',
      ).catch(() => null);
      if (me && !me.phoneHash) {
        setNeedsPhone(true);
        setError(null);
        return;
      }

      const entries = await readPhoneBook();

      // Один хэш на номер; дубли телефонов схлопываем.
      const byHash = new Map<string, PhoneEntry>();
      for (const entry of entries) {
        const hash = await hashPhone(entry.phone);
        if (hash && !byHash.has(hash)) byHash.set(hash, entry);
      }

      const { users, matchedHashes, truncated } = await matchContacts(
        [...byHash.keys()],
        {
          onProgress: (done, total) => setProgress({ done, total }),
        },
      );

      const registeredList = sortUsers(users);
      const invitableList = sortInvitable(
        [...byHash.entries()]
          .filter(([hash]) => !matchedHashes.has(hash))
          .map(([, entry]) => ({
            id: entry.id,
            name: entry.name,
            phone: entry.phone,
          })),
      );

      setRegistered(registeredList);
      setInvitable(invitableList);
      setStats({
        scanned: entries.length,
        unique: byHash.size,
        registered: registeredList.length,
        truncated,
      });

      const userId = userIdRef.current;
      if (userId) {
        const cache: ContactsCache = {
          registered: registeredList,
          invitable: invitableList,
        };
        await AsyncStorage.setItem(cacheKey(userId), JSON.stringify(cache));
      }

      // Сохраняем найденных за аккаунтом, чтобы те же контакты появились в вебе.
      void syncContactsToServer(registeredList.map((u) => u.id));
    } catch (e: unknown) {
      setError(errorMessage(e, 'Не удалось проверить контакты'));
    } finally {
      setImporting(false);
      setProgress(null);
    }
  }, [permission]);

  // Держим актуальную ссылку, чтобы setMyPhone мог продолжить импорт.
  useEffect(() => {
    startImportRef.current = startImport;
  }, [startImport]);

  const setMyPhone = useCallback(async (phone: string) => {
    setError(null);
    try {
      await apiRequest<void>('/users/me/phone', {
        method: 'PATCH',
        body: { phone },
      });
      setNeedsPhone(false);
      // Номер сохранён — сразу продолжаем импорт, без повторного нажатия.
      await startImportRef.current?.();
    } catch (e: unknown) {
      setError(errorMessage(e, 'Не удалось сохранить номер'));
    }
  }, []);

  return {
    permission,
    importing,
    progress,
    registered,
    invitable,
    stats,
    error,
    needsPhone,
    requestAccess,
    startImport,
    setMyPhone,
  };
}

/** Очистка кэша контактов (вызывается при логауте). */
export async function clearContactsCache(userId?: string | null): Promise<void> {
  try {
    if (userId) {
      await AsyncStorage.removeItem(cacheKey(userId));
      return;
    }
    const keys = await AsyncStorage.getAllKeys();
    await AsyncStorage.multiRemove(
      keys.filter(
        (k) =>
          k.startsWith(CACHE_KEY_PREFIX) ||
          // Старый ключ (v1) тоже подчищаем.
          k.startsWith('messenger.contacts.'),
      ),
    );
  } catch {
    // Кэш — не критичные данные.
  }
}
