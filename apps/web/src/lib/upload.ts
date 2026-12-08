import { Limits, type Attachment } from '@messenger/shared';
import { ApiRequestError, apiRequest } from './api';

/** Читает файл в data-URL (base64) — в таком виде его ждёт POST /attachments. */
function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Не удалось прочитать файл'));
    reader.readAsDataURL(file);
  });
}

/** Загружает файл на сервер и возвращает метаданные вложения. */
export async function uploadAttachment(file: File): Promise<Attachment> {
  if (file.size > Limits.attachmentMaxBytes) {
    throw new ApiRequestError(
      `Файл слишком большой (максимум ${Math.round(
        Limits.attachmentMaxBytes / (1024 * 1024),
      )} МБ)`,
      413,
    );
  }
  const data = await readAsDataUrl(file);
  return apiRequest<Attachment>('/attachments', {
    method: 'POST',
    body: JSON.stringify({
      name: file.name,
      mime: file.type || 'application/octet-stream',
      data,
    }),
  });
}

/** Человекочитаемый размер файла: «12 Б», «3.4 КБ», «1.2 МБ». */
export function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} Б`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} КБ`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} МБ`;
}
