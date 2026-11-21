import { Limits, type UserPreview } from '@messenger/shared';
import { ApiRequestError, apiRequest } from './api';

/**
 * Сопоставление телефонной книги с пользователями приложения.
 *
 * `POST /users/contacts` принимает пачки хэшей и возвращает найденных
 * пользователей, но не говорит, какому хэшу кто соответствует. Чтобы разделить
 * контакты на «уже в приложении» и «можно пригласить», клиент сам находит
 * совпавшие хэши: делит выборку на части и сужает поиск — если в части никого
 * не нашли, всю часть отбрасываем одним запросом, иначе делим её дальше.
 *
 * Пока зарегистрированных знакомых мало (обычная ситуация), это стоит всего
 * несколько запросов на всю книгу.
 */

/** Сколько хэшей можно отправить за один запрос (ограничение сервера). */
const MAX_BATCH = Limits.contactsMaxHashes;

/** Размер части на верхнем уровне: меньше — но глубже рекурсия. */
const CHUNK = 32;

/**
 * Предохранитель от «шторма» запросов, если зарегистрированы очень многие.
 * При достижении лимита сопоставление останавливается, что есть — возвращаем.
 */
const MAX_REQUESTS = 150;

export interface ContactMatch {
  /** Все найденные пользователи (без дублей). */
  users: UserPreview[];
  /** Хэши, для которых сервер вернул пользователя. */
  matchedHashes: Set<string>;
  /** Достигнут ли предохранитель запросов (результат может быть неполным). */
  truncated: boolean;
}

interface MatchOptions {
  /** Вызывается после обработки каждой верхнеуровневой части. */
  onProgress?: (done: number, total: number) => void;
}

function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    out.push(items.slice(i, i + size));
  }
  return out;
}

/** На 429 сервер просит подождать минуту; повторяем ровно один раз. */
const RETRY_WAIT_MS = 60_000;
const sleep = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));

function lookup(batch: string[]): Promise<UserPreview[]> {
  const post = () =>
    apiRequest<UserPreview[]>('/users/contacts', {
      method: 'POST',
      body: { hashes: batch },
    });
  return post().catch(async (e: unknown) => {
    if (e instanceof ApiRequestError && e.status === 429) {
      await sleep(RETRY_WAIT_MS);
      return post();
    }
    throw e;
  });
}

export async function matchContacts(
  hashes: string[],
  { onProgress }: MatchOptions = {},
): Promise<ContactMatch> {
  const unique = [...new Set(hashes)];
  const users = new Map<string, UserPreview>();
  const matchedHashes = new Set<string>();
  let requests = 0;
  let truncated = false;

  const withinLimit = () => requests < MAX_REQUESTS;

  async function probe(batch: string[]): Promise<void> {
    if (batch.length === 0 || !withinLimit()) {
      if (!withinLimit()) truncated = true;
      return;
    }
    requests += 1;
    const found = await lookup(batch);
    for (const user of found) users.set(user.id, user);

    // Никого не нашли — вся часть мимо, дальше делить нечего.
    if (found.length === 0) return;
    // Один хэш и есть попадание.
    if (batch.length === 1) {
      matchedHashes.add(batch[0]);
      return;
    }
    const mid = Math.floor(batch.length / 2);
    await probe(batch.slice(0, mid));
    await probe(batch.slice(mid));
  }

  const parts = chunk(unique, Math.min(CHUNK, MAX_BATCH));
  for (let i = 0; i < parts.length; i += 1) {
    await probe(parts[i]);
    onProgress?.(i + 1, parts.length);
  }

  return { users: [...users.values()], matchedHashes, truncated };
}
