/**
 * Форматирование приложения. Базовые функции берём из `@messenger/shared`,
 * чтобы формат совпадал с вебом и сервером.
 */
export {
  stripAt,
  toInitials,
  formatTime,
  formatPreviewTime,
  formatDuration,
} from '@messenger/shared';

/** Человекочитаемый размер файла: «512 Б», «3.4 КБ», «1.2 МБ». */
export function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} Б`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} КБ`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} МБ`;
}
