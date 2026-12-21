import { STICKER_PACKS, findSticker, type StickerDef } from '@messenger/shared';

/**
 * URL картинок стикеров. Vite сам подставит хешированные пути и корректный
 * относительный base (`./`), поэтому картинки работают и в вебе, и в Electron.
 */
const modules = import.meta.glob('../assets/stickers/*.png', {
  eager: true,
  query: '?url',
  import: 'default',
}) as Record<string, string>;

const STICKER_URLS: Record<string, string> = {};
for (const [path, url] of Object.entries(modules)) {
  const match = /\/([^/]+)\.png$/.exec(path);
  if (match) {
    STICKER_URLS[match[1]] = url;
  }
}

/** URL картинки стикера по id или undefined, если ассета нет. */
export function stickerImageUrl(id: string): string | undefined {
  return STICKER_URLS[id];
}

export { STICKER_PACKS, findSticker };
export type { StickerDef };
