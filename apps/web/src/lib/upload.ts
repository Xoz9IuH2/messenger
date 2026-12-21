import { Limits, type Attachment, type AttachmentKind } from '@messenger/shared';
import { API_URL } from '../config';
import { ApiRequestError, UPLOAD_TIMEOUT_MS } from './api';
import { getToken } from './session';

/** Читает файл в data-URL (base64) — в таком виде его ждёт POST /attachments. */
function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Не удалось прочитать файл'));
    reader.readAsDataURL(file);
  });
}

export interface UploadAttachmentOptions {
  /** `voice` — запись голосового сообщения, иначе обычный файл. */
  kind?: AttachmentKind;
  /** Длительность аудио/голосового в миллисекундах. */
  durationMs?: number;
  /** Прогресс отправки на сервер в процентах (0–100). */
  onProgress?: (percent: number) => void;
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

/**
 * Отправляет JSON через XMLHttpRequest — так браузер отдаёт реальный прогресс
 * загрузки (fetch таких событий не предоставляет).
 */
function sendUpload(
  payload: string,
  onProgress?: (percent: number) => void,
): Promise<Attachment> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${API_URL}/attachments`);
    xhr.setRequestHeader('Content-Type', 'application/json');
    const token = getToken();
    if (token) xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    xhr.timeout = UPLOAD_TIMEOUT_MS;

    xhr.upload.onprogress = (event) => {
      if (!event.lengthComputable || event.total <= 0) return;
      onProgress?.(Math.min(99, Math.round((event.loaded / event.total) * 100)));
    };

    xhr.onload = () => {
      let data: unknown = null;
      try {
        data = xhr.responseText ? (JSON.parse(xhr.responseText) as unknown) : null;
      } catch {
        // Не JSON — оставляем null.
      }
      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress?.(100);
        resolve(data as Attachment);
        return;
      }
      reject(new ApiRequestError(extractMessage(data, xhr.status), xhr.status));
    };
    xhr.onerror = () =>
      reject(new ApiRequestError('Не удалось загрузить файл. Проверьте соединение', 0));
    xhr.ontimeout = () =>
      reject(new ApiRequestError('Сервер не отвечает. Проверьте соединение', 0));
    xhr.onabort = () => reject(new ApiRequestError('Загрузка отменена', 0));

    xhr.send(payload);
  });
}

/** Загружает файл на сервер и возвращает метаданные вложения. */
export async function uploadAttachment(
  file: File,
  options: UploadAttachmentOptions = {},
): Promise<Attachment> {
  if (file.size > Limits.attachmentMaxBytes) {
    throw new ApiRequestError(
      `Файл слишком большой (максимум ${Math.round(
        Limits.attachmentMaxBytes / (1024 * 1024),
      )} МБ)`,
      413,
    );
  }
  const data = await readAsDataUrl(file);
  const payload = JSON.stringify({
    name: file.name,
    mime: file.type || 'application/octet-stream',
    data,
    ...(options.kind ? { kind: options.kind } : {}),
    ...(options.durationMs
      ? { durationMs: Math.max(1, Math.round(options.durationMs)) }
      : {}),
  });
  return sendUpload(payload, options.onProgress);
}

/** Человекочитаемый размер файла: «12 Б», «3.4 КБ», «1.2 МБ». */
export function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} Б`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} КБ`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} МБ`;
}
