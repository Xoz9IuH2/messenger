import type { UserPreview } from '@messenger/shared';
import { apiRequest } from './api';

/**
 * Контакты аккаунта на сервере.
 *
 * Контракт (заполняется на бэкенде):
 *   POST /contacts  { userIds: string[] }  -> 204   (мержит, идемпотентно)
 *   GET  /contacts                         -> UserPreview[]
 *
 * Зачем: телефонная книга есть только у телефона, а контакты должны быть видны
 * и в веб-версии. Поэтому найденные на телефоне люди сохраняются за аккаунтом.
 * Пока эндпоинт не развёрнут, всё работает на локальном кэше (без ошибок).
 */

/** Сохранить найденных людей за аккаунтом. Ошибку глушим — это не критично. */
export async function syncContactsToServer(
  userIds: string[],
): Promise<void> {
  if (userIds.length === 0) return;
  try {
    await apiRequest<void>('/contacts', {
      method: 'POST',
      body: { userIds },
    });
  } catch {
    // Эндпоинт ещё не готов или сеть упала — локальный кэш всё равно есть.
  }
}

/**
 * Контакты аккаунта с сервера.
 * `null` — эндпоинт ещё не развёрнут (404) или запрос не удался.
 */
export async function fetchServerContacts(): Promise<UserPreview[] | null> {
  try {
    return await apiRequest<UserPreview[]>('/contacts');
  } catch {
    // Пока эндпоинта нет — молча откатываемся на локальный кэш.
    return null;
  }
}
