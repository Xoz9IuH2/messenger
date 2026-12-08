/**
 * Чистая логика чатов, общая для веба и мобилки.
 *
 * Никаких React/сокетов здесь нет — только преобразования над `Room`/`Message`.
 * Именно это чаще всего дублировалось в двух приложениях и расходилось
 * (например, обработка `room:deleted` правилась в двух местах).
 */
import type { Room } from './index.js';

/** Отображаемое имя чата: у лички — собеседник, у группы/комнаты — название. */
export function roomDisplayName(room: Room): string {
  if (room.type === 'private') {
    return room.peer?.username ?? 'Личка';
  }
  if (room.type === 'group') {
    return room.name ?? 'Группа';
  }
  return room.name ?? 'Чат';
}

/** Текст последнего сообщения для превью или заглушка, если чат пустой. */
export function roomPreviewText(room: Room): string {
  return room.lastMessage?.text ?? 'Нет сообщений';
}

/** Время последней активности чата — для сортировки (чаты без сообщений вниз). */
export function roomActivityTime(room: Room): number {
  const iso = room.lastMessage?.createdAt ?? room.createdAt;
  const time = new Date(iso).getTime();
  return Number.isNaN(time) ? 0 : time;
}

/** Сортирует чаты по последней активности: свежие сверху. Не мутирует вход. */
export function sortRoomsByActivity(rooms: Room[]): Room[] {
  return [...rooms].sort((a, b) => roomActivityTime(b) - roomActivityTime(a));
}

/**
 * Склеивает более старые сообщения с уже загруженными, без дублей по id.
 * Порядок сохраняется: `older` идёт перед `existing` (обе части — по возрастанию времени).
 */
export function prependMessages<T extends { id: string }>(
  older: T[],
  existing: T[],
): T[] {
  const seen = new Set(existing.map((m) => m.id));
  const fresh = older.filter((m) => !seen.has(m.id));
  if (fresh.length === 0) return existing;
  return [...fresh, ...existing];
}
