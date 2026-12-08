import { resolve } from 'node:path';

/** Префикс URL, под которым статика раздаёт загруженные файлы. */
export const UPLOAD_URL_PREFIX = '/uploads/';

/**
 * Каталог для загруженных файлов. Переопределяется `UPLOAD_DIR`; по умолчанию —
 * `uploads/` в рабочем каталоге API. Каталог в .gitignore.
 */
export function uploadDir(): string {
  return process.env.UPLOAD_DIR ?? resolve(process.cwd(), 'uploads');
}
