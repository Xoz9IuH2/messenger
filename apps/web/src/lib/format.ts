/**
 * Форматтеры приложения. Реализация живёт в `@messenger/shared`, чтобы веб и
 * мобилка не расходились. Файл оставлен как привычная точка входа для импортов.
 */
export {
  stripAt,
  toInitials,
  formatTime,
  formatPreviewTime,
  formatDuration,
} from '@messenger/shared';
