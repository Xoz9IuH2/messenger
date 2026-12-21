import { API_URL } from '../config';
import { getToken } from './session';

/**
 * Ошибка запроса с сохранённым HTTP-статусом.
 * `status === 0` — ответа не было: таймаут или нет сети.
 */
export class ApiRequestError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiRequestError';
    this.status = status;
  }
}

/** Абсолютный адрес файла вложения по относительному `url` из API. */
export function attachmentUrl(url: string): string {
  return `${API_URL}${url}`;
}

/** Через сколько миллисекунд считаем, что сервер не ответил. */
const REQUEST_TIMEOUT_MS = 15_000;

/** Загрузка вложения в base64 может идти долго — даём отдельный запас. */
export const UPLOAD_TIMEOUT_MS = 120_000;

let unauthorizedHandler: (() => void) | null = null;

/** Колбэк на «токен протух»: запрос ушёл с токеном, а сервер ответил 401. */
export function setUnauthorizedHandler(fn: (() => void) | null): void {
  unauthorizedHandler = fn;
}

function notifyUnauthorized(): void {
  try {
    unauthorizedHandler?.();
  } catch {
    // Обработчик не должен ронять запрос.
  }
}

function extractMessage(data: unknown, status: number): string {
  if (data && typeof data === 'object') {
    const record = data as Record<string, unknown>;
    if (Array.isArray(record.message)) return record.message.map(String).join(', ');
    if (typeof record.message === 'string') return record.message;
    if (typeof record.error === 'string') return record.error;
  }
  return `Ошибка ${status}`;
}

export async function apiRequest<T>(
  path: string,
  init: RequestInit = {},
  timeoutMs: number = REQUEST_TIMEOUT_MS,
): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  const token = getToken();
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  // Без таймаута запрос может висеть бесконечно, а экран — в «Загрузка…».
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  let response: Response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      ...init,
      headers,
      signal: controller.signal,
    });
  } catch (e: unknown) {
    if (controller.signal.aborted) {
      throw new ApiRequestError('Сервер не отвечает. Проверьте соединение', 0);
    }
    throw e;
  } finally {
    clearTimeout(timer);
  }

  const raw = await response.text();
  let data: unknown = null;
  try {
    data = raw ? (JSON.parse(raw) as unknown) : null;
  } catch {
    // Не JSON — оставляем null.
  }

  if (!response.ok) {
    // 401 с токеном = сессия протухла; без токена — обычная ошибка логина.
    if (response.status === 401 && token) notifyUnauthorized();
    throw new ApiRequestError(
      extractMessage(data, response.status),
      response.status,
    );
  }

  return data as T;
}
