import { Platform } from 'react-native';
import { File } from 'expo-file-system';
import {
  Limits,
  type Attachment,
  type AttachmentKind,
} from '@messenger/shared';
import { API_URL } from './config';
import { getToken } from './auth-storage';
import { ApiRequestError, UPLOAD_TIMEOUT_MS } from './api';

/** Описание локального файла, выбранного пикером или записанного на устройстве. */
export interface LocalFile {
  uri: string;
  name: string;
  /** MIME, если пикер его уже знает; иначе определяется по расширению. */
  mime?: string | null;
  /** Размер в байтах, если известен заранее. */
  size?: number | null;
}

export interface UploadAttachmentOptions {
  /** `voice` — голосовое сообщение, иначе обычный файл. */
  kind?: AttachmentKind;
  /** Длительность аудио/видео в миллисекундах. */
  durationMs?: number;
  /** Прогресс отправки на сервер в процентах (0–100). */
  onProgress?: (percent: number) => void;
}

const MIME_BY_EXTENSION: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  gif: 'image/gif',
  webp: 'image/webp',
  heic: 'image/heic',
  heif: 'image/heif',
  bmp: 'image/bmp',
  mp4: 'video/mp4',
  mov: 'video/quicktime',
  webm: 'video/webm',
  mkv: 'video/x-matroska',
  avi: 'video/x-msvideo',
  '3gp': 'video/3gpp',
  mp3: 'audio/mpeg',
  m4a: 'audio/mp4',
  aac: 'audio/aac',
  ogg: 'audio/ogg',
  oga: 'audio/ogg',
  opus: 'audio/opus',
  wav: 'audio/wav',
  flac: 'audio/flac',
  amr: 'audio/amr',
  pdf: 'application/pdf',
  txt: 'text/plain',
  csv: 'text/csv',
  json: 'application/json',
  rtf: 'application/rtf',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ppt: 'application/vnd.ms-powerpoint',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  zip: 'application/zip',
  rar: 'application/vnd.rar',
  '7z': 'application/x-7z-compressed',
  gz: 'application/gzip',
  tar: 'application/x-tar',
};

/** Определяет MIME по расширению имени файла. */
export function guessMime(name: string, fallback = 'application/octet-stream'): string {
  const match = /\.([a-z0-9]+)$/i.exec(name);
  if (!match) return fallback;
  return MIME_BY_EXTENSION[match[1].toLowerCase()] ?? fallback;
}

function normalizeMime(mime: string | null | undefined, name: string): string {
  const base = (mime ?? '').split(';')[0]?.trim().toLowerCase();
  if (base && /^[a-z0-9][a-z0-9!#$&^_.+-]*\/[a-z0-9][a-z0-9!#$&^_.+-]*$/.test(base)) {
    return base;
  }
  return guessMime(name);
}

function inferNameFromUri(uri: string, fallback: string): string {
  const withoutQuery = uri.split('?')[0] ?? uri;
  const tail = withoutQuery.split('/').pop() ?? '';
  try {
    const decoded = decodeURIComponent(tail);
    return decoded || fallback;
  } catch {
    return tail || fallback;
  }
}

/**
 * Читает файл в base64. На нативной платформе — через expo-file-system,
 * на web (если приложение открыто в браузере) — через fetch + FileReader.
 */
async function readFileBase64(
  uri: string,
  mime: string,
): Promise<{ data: string; size: number }> {
  if (Platform.OS === 'web') {
    const res = await fetch(uri);
    if (!res.ok) throw new Error('Не удалось прочитать файл');
    const blob = await res.blob();
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error('Не удалось прочитать файл'));
      reader.readAsDataURL(blob);
    });
    return { data: dataUrl, size: blob.size };
  }

  // Пикер может вернуть content:// (Android) или file:// — File умеет оба.
  const file = new File(uri);
  const base64 = await file.base64();
  const size =
    typeof file.size === 'number' && file.size > 0
      ? file.size
      : Math.floor((base64.length * 3) / 4);
  return { data: `data:${mime};base64,${base64}`, size };
}

/** Загружает файл на сервер через `POST /attachments` и возвращает метаданные. */
export async function uploadAttachment(
  file: LocalFile,
  options: UploadAttachmentOptions = {},
): Promise<Attachment> {
  const name = file.name || inferNameFromUri(file.uri, 'file');
  const mime = normalizeMime(file.mime, name);

  if (
    typeof file.size === 'number' &&
    file.size > Limits.attachmentMaxBytes
  ) {
    throw new ApiRequestError(
      `Файл слишком большой (максимум ${Math.round(
        Limits.attachmentMaxBytes / (1024 * 1024),
      )} МБ)`,
      413,
    );
  }

  const { data, size } = await readFileBase64(file.uri, mime);
  if (size > Limits.attachmentMaxBytes) {
    throw new ApiRequestError(
      `Файл слишком большой (максимум ${Math.round(
        Limits.attachmentMaxBytes / (1024 * 1024),
      )} МБ)`,
      413,
    );
  }

  const payload = JSON.stringify({
    name,
    mime,
    data,
    ...(options.kind ? { kind: options.kind } : {}),
    ...(options.durationMs
      ? { durationMs: Math.max(1, Math.round(options.durationMs)) }
      : {}),
  });

  // XMLHttpRequest (а не fetch) — ради событий прогресса отправки.
  return new Promise<Attachment>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${API_URL}/attachments`);
    xhr.setRequestHeader('Content-Type', 'application/json');
    xhr.timeout = UPLOAD_TIMEOUT_MS;

    xhr.upload.onprogress = (event) => {
      if (!event.lengthComputable || event.total <= 0) return;
      options.onProgress?.(
        Math.min(99, Math.round((event.loaded / event.total) * 100)),
      );
    };

    xhr.onload = () => {
      let parsed: unknown = null;
      try {
        parsed = xhr.responseText ? JSON.parse(xhr.responseText) : null;
      } catch {
        parsed = null;
      }
      if (xhr.status >= 200 && xhr.status < 300) {
        options.onProgress?.(100);
        resolve(parsed as Attachment);
        return;
      }
      let message = `Ошибка ${xhr.status}`;
      if (parsed && typeof parsed === 'object') {
        const record = parsed as Record<string, unknown>;
        if (Array.isArray(record.message)) {
          message = record.message.map(String).join('; ');
        } else if (typeof record.message === 'string') {
          message = record.message;
        } else if (typeof record.error === 'string') {
          message = record.error;
        }
      }
      reject(new ApiRequestError(message, xhr.status));
    };
    xhr.onerror = () =>
      reject(
        new ApiRequestError(
          'Не удалось загрузить файл. Проверьте соединение',
          0,
        ),
      );
    xhr.ontimeout = () =>
      reject(
        new ApiRequestError('Сервер не отвечает. Проверьте соединение', 0),
      );
    xhr.onabort = () => reject(new ApiRequestError('Загрузка отменена', 0));

    xhr.send(payload);
  });
}

export type { AttachmentKind };
