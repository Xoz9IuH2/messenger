import { API_URL } from './config';
import { getToken } from './auth-storage';

/** Полный URL вложения по относительному пути `/uploads/...` с сервера. */
export function attachmentUrl(url: string): string {
  if (/^https?:\/\//i.test(url)) return url;
  return `${API_URL}${url}`;
}

type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

/**
 * Ошибка запроса с сохранённым HTTP-статусом (нужно, например, для 429).
 * `status === 0` означает, что ответа не было: таймаут или нет сети.
 */
export class ApiRequestError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiRequestError';
    this.status = status;
  }
}

interface RequestOptions {
  method?: Method;
  body?: unknown;
  token?: string | null;
  /** Свой таймаут в миллисекундах (для загрузки файлов). */
  timeoutMs?: number;
}

/** Через сколько секунд считаем, что сервер не ответил. */
const REQUEST_TIMEOUT_MS = 15_000;

/** Увеличенный таймаут для загрузки файлов в base64: до 25 МБ идут дольше. */
export const UPLOAD_TIMEOUT_MS = 120_000;

type UnauthorizedHandler = () => void;
let unauthorizedHandler: UnauthorizedHandler | null = null;

/**
 * Колбэк на «токен протух»: запрос ушёл с токеном, а сервер ответил 401.
 * Регистрируется в корневом layout и разлогинивает пользователя.
 * `null` — снять обработчик.
 */
export function setUnauthorizedHandler(fn: UnauthorizedHandler | null): void {
  unauthorizedHandler = fn;
}

function notifyUnauthorized(): void {
  if (!unauthorizedHandler) return;
  try {
    unauthorizedHandler();
  } catch {
    // Обработчик не должен ронять запрос.
  }
}

export async function apiRequest<T>(
  path: string,
  { method = 'GET', body, token, timeoutMs = REQUEST_TIMEOUT_MS }: RequestOptions = {},
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };

  // Если token не передан явно — берём из SecureStore/localStorage
  const actualToken = token ?? (await getToken());
  if (actualToken) {
    headers.Authorization = `Bearer ${actualToken}`;
  }

  // Без таймаута запрос может висеть бесконечно и экран останется в «Загрузка…».
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });
  } catch (e: unknown) {
    if (controller.signal.aborted) {
      throw new ApiRequestError(
        'Сервер не отвечает. Проверьте соединение',
        0,
      );
    }
    throw e;
  } finally {
    clearTimeout(timer);
  }

  const text = await res.text();
  let data: unknown = null;
  try {
    data = text ? (JSON.parse(text) as unknown) : null;
  } catch {
    // не JSON — оставим null
  }

  if (!res.ok) {
    // 401 с токеном = сессия протухла. Понимаем только если токен был, иначе
    // это обычная ошибка ввода пароля на логине.
    if (res.status === 401 && actualToken) {
      notifyUnauthorized();
    }
    throw new ApiRequestError(extractErrorMessage(data, res.status), res.status);
  }

  return data as T;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function extractErrorMessage(data: unknown, status: number): string {
  if (isRecord(data)) {
    if (Array.isArray(data.message)) {
      return data.message.map(String).join('; ');
    }
    if (typeof data.message === 'string') return data.message;
    if (typeof data.error === 'string') return data.error;
  }
  return `Ошибка ${status}`;
}
