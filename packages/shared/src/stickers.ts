/**
 * Реестр стикеров - единый для API, веба и мобилки.
 *
 * Каждый стикер - это запись в наборе (`STICKER_PACKS`) с уникальным `id`.
 * Картинки лежат отдельно в клиентах (`apps/web/src/assets/stickers` и
 * `apps/mobile/assets/stickers`) под именем `<id>.png`, поэтому добавить новый
 * набор можно без изменения контрактов: достаточно описать его здесь и
 * положить PNG с теми же id в оба клиента.
 *
 * Старые id не удаляем: в БД уже могут быть сообщения со старыми стикерами.
 */

export interface StickerDef {
  /** Уникальный id стикера, например `aurora-love`. Хранится в БД у сообщения. */
  id: string;
  /** id набора, к которому относится стикер. */
  packId: string;
  /** Название для подсказки/alt-текста. */
  name: string;
  /** Слова для поиска по стикерам (в нижнем регистре). */
  keywords: string[];
}

export interface StickerPackDef {
  id: string;
  name: string;
  author: string;
  description: string;
  /** Версия пака: помогает клиентам понимать, какой набор актуальный. */
  version: number;
  stickers: StickerDef[];
}

const AURORA_V2_STICKERS: StickerDef[] = [
  { id: 'aurora2-01', packId: 'aurora-v2', name: 'Стикер 1', keywords: ['aurora', 'стикер', '1'] },
  { id: 'aurora2-02', packId: 'aurora-v2', name: 'Стикер 2', keywords: ['aurora', 'стикер', '2'] },
  { id: 'aurora2-03', packId: 'aurora-v2', name: 'Стикер 3', keywords: ['aurora', 'стикер', '3'] },
  { id: 'aurora2-04', packId: 'aurora-v2', name: 'Стикер 4', keywords: ['aurora', 'стикер', '4'] },
  { id: 'aurora2-05', packId: 'aurora-v2', name: 'Стикер 5', keywords: ['aurora', 'стикер', '5'] },
  { id: 'aurora2-06', packId: 'aurora-v2', name: 'Стикер 6', keywords: ['aurora', 'стикер', '6'] },
  { id: 'aurora2-07', packId: 'aurora-v2', name: 'Стикер 7', keywords: ['aurora', 'стикер', '7'] },
  { id: 'aurora2-08', packId: 'aurora-v2', name: 'Стикер 8', keywords: ['aurora', 'стикер', '8'] },
  { id: 'aurora2-09', packId: 'aurora-v2', name: 'Стикер 9', keywords: ['aurora', 'стикер', '9'] },
];

/** Старый временный набор: оставлен для совместимости со старыми сообщениями. */
const AURORA_LEGACY_STICKERS: StickerDef[] = [
  { id: 'aurora-hello', packId: 'aurora', name: 'Привет', keywords: ['привет', 'здравствуй', 'hi', 'hello'] },
  { id: 'aurora-love', packId: 'aurora', name: 'Любовь', keywords: ['любовь', 'сердце', 'love', 'heart'] },
  { id: 'aurora-laugh', packId: 'aurora', name: 'Смех', keywords: ['смех', 'ха-ха', 'lol', 'laugh'] },
  { id: 'aurora-wow', packId: 'aurora', name: 'Вау', keywords: ['вау', 'удивление', 'wow'] },
  { id: 'aurora-sad', packId: 'aurora', name: 'Грусть', keywords: ['грусть', 'плачу', 'sad'] },
  { id: 'aurora-fire', packId: 'aurora', name: 'Огонь', keywords: ['огонь', 'жарко', 'fire'] },
  { id: 'aurora-like', packId: 'aurora', name: 'Класс', keywords: ['класс', 'лайк', 'like', 'ok'] },
  { id: 'aurora-party', packId: 'aurora', name: 'Праздник', keywords: ['праздник', 'ура', 'party'] },
  { id: 'aurora-sleep', packId: 'aurora', name: 'Спокойной ночи', keywords: ['спать', 'ночь', 'sleep'] },
  { id: 'aurora-thanks', packId: 'aurora', name: 'Спасибо', keywords: ['спасибо', 'благодарю', 'thanks'] },
];

/**
 * Все доступные наборы. Первый — актуальный набор, который показываем в UI.
 * Старые наборы оставлены, чтобы старые сообщения продолжали рендериться.
 */
export const STICKER_PACKS: StickerPackDef[] = [
  {
    id: 'aurora-v2',
    name: 'Aurora',
    author: 'Aurora',
    description: 'Актуальный набор стикеров Aurora',
    version: 2,
    stickers: AURORA_V2_STICKERS,
  },
  {
    id: 'aurora',
    name: 'Aurora (legacy)',
    author: 'Aurora',
    description: 'Старый временный набор Aurora',
    version: 1,
    stickers: AURORA_LEGACY_STICKERS,
  },
];

/** Плоский список всех стикеров всех наборов. */
export const STICKERS: StickerDef[] = STICKER_PACKS.flatMap((pack) => pack.stickers);

/** Допустимые id стикеров (для валидации на сервере). */
export const STICKER_IDS: readonly string[] = STICKERS.map((sticker) => sticker.id);

const STICKER_BY_ID = new Map<string, StickerDef>(
  STICKERS.map((sticker) => [sticker.id, sticker]),
);

const PACK_BY_ID = new Map<string, StickerPackDef>(
  STICKER_PACKS.map((pack) => [pack.id, pack]),
);

export function isStickerId(value: string): boolean {
  return STICKER_BY_ID.has(value);
}

export function findSticker(id: string): StickerDef | undefined {
  return STICKER_BY_ID.get(id);
}

export function findStickerPack(id: string): StickerPackDef | undefined {
  return PACK_BY_ID.get(id);
}
