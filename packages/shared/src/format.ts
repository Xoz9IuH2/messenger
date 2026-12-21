/**
 * Форматтеры, общие для веба и мобилки.
 *
 * Здесь только чистые функции без зависимостей от DOM/React Native, поэтому
 * модуль безопасно тянется и в `apps/web`, и в `apps/mobile`. Раньше эти же
 * функции были скопированы в обоих приложениях и расходились — теперь источник
 * правды один.
 *
 * Важно: намеренно не используем `Intl` — в мобильном Hermes он поддерживается
 * неполно, а формат вывода должен совпадать с вебом.
 */

/** Убирает ведущие @ и пробелы: "@user" → "user". */
export function stripAt(value: string): string {
  return value.trim().replace(/^@+/, '');
}

/**
 * Клиентская проверка email: непустые части до и после «@» и домен с точкой.
 * Сервер проверяет строже (@IsEmail); здесь — чтобы не гонять заведомо
 * неверное значение и дать понятную ошибку до запроса.
 */
export function isValidEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

/** Инициалы для аватара: "john_doe" → "JD", "alice" → "AL", "" → "?". */
export function toInitials(source: string): string {
  const parts = source.split(/[\s_.@-]+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

function pad2(n: number): string {
  return n.toString().padStart(2, '0');
}

/** Время как HH:MM. Пустая строка, если даты нет. */
export function formatTime(iso?: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

/** Время для списка чатов: сегодня — HH:MM, иначе — ДД.ММ. */
export function formatPreviewTime(iso?: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  const now = new Date();
  const sameDay =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();
  if (sameDay) return formatTime(iso);
  return d.toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit' });
}

/**
 * Длительность аудио/видео в человекочитаемом виде:
 * 75_000 → «1:15», 3_600_000 → «1:00:00». Отрицательное/пустое — «0:00».
 */
export function formatDuration(ms?: number | null): string {
  if (!ms || ms < 0) return '0:00';
  const totalSeconds = Math.floor(ms / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  if (hours > 0) {
    return `${hours}:${pad2(minutes)}:${pad2(seconds)}`;
  }
  return `${minutes}:${pad2(seconds)}`;
}

function groupThousands(intPart: string): string {
  return intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

/** Цена в долларах с двумя знаками: 1234.5 → "$1,234.50". */
export function formatUsd(value: number): string {
  const sign = value < 0 ? '-' : '';
  const fixed = Math.abs(value).toFixed(2);
  const [int, frac] = fixed.split('.');
  return `${sign}$${groupThousands(int)}.${frac}`;
}

/** Компактная капитализация: 1_234_000 → "$1.2M". */
export function formatCompactUsd(value: number): string {
  const sign = value < 0 ? '-' : '';
  const abs = Math.abs(value);
  const units: Array<[number, string]> = [
    [1e12, 'T'],
    [1e9, 'B'],
    [1e6, 'M'],
    [1e3, 'K'],
  ];
  for (const [size, suffix] of units) {
    if (abs >= size) {
      const scaled = (abs / size).toFixed(1).replace(/\.0$/, '');
      return `${sign}$${scaled}${suffix}`;
    }
  }
  return `${sign}$${abs.toFixed(2)}`;
}

/** Изменение за 24ч со знаком: 3.2 → "+3.20%", -1 → "-1.00%". */
export function formatChangePercent(value: number): string {
  const sign = value > 0 ? '+' : '';
  return `${sign}${value.toFixed(2)}%`;
}

/**
 * Сравнение строк без учёта регистра — для алфавитных списков.
 *
 * Намеренно не `localeCompare('ru')`: в Hermes локали поддерживаются неполно.
 * Для имён и username регистронезависимого порядка достаточно.
 */
export function compareNames(a: string, b: string): number {
  const x = a.toLowerCase();
  const y = b.toLowerCase();
  if (x < y) return -1;
  if (x > y) return 1;
  return 0;
}
