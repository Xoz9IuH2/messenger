import type { ImageSourcePropType } from 'react-native';
import {
  STICKER_PACKS,
  findSticker,
  type StickerDef,
} from '@messenger/shared';
import auroraHello from '../assets/stickers/aurora-hello.png';
import auroraLove from '../assets/stickers/aurora-love.png';
import auroraLaugh from '../assets/stickers/aurora-laugh.png';
import auroraWow from '../assets/stickers/aurora-wow.png';
import auroraSad from '../assets/stickers/aurora-sad.png';
import auroraFire from '../assets/stickers/aurora-fire.png';
import auroraLike from '../assets/stickers/aurora-like.png';
import auroraParty from '../assets/stickers/aurora-party.png';
import auroraSleep from '../assets/stickers/aurora-sleep.png';
import auroraThanks from '../assets/stickers/aurora-thanks.png';
import aurora201 from '../assets/stickers/aurora2-01.png';
import aurora202 from '../assets/stickers/aurora2-02.png';
import aurora203 from '../assets/stickers/aurora2-03.png';
import aurora204 from '../assets/stickers/aurora2-04.png';
import aurora205 from '../assets/stickers/aurora2-05.png';
import aurora206 from '../assets/stickers/aurora2-06.png';
import aurora207 from '../assets/stickers/aurora2-07.png';
import aurora208 from '../assets/stickers/aurora2-08.png';
import aurora209 from '../assets/stickers/aurora2-09.png';

/**
 * Статическая карта «id стикера → PNG». Metro не умеет динамически
 * подставлять require/import, поэтому каждый файл перечислен явно.
 * При замене набора стикеров достаточно обновить id в `packages/shared/src/stickers.ts`
 * и положить PNG с теми же именами в `assets/stickers/`.
 */
export const STICKER_IMAGES: Record<string, ImageSourcePropType> = {
  'aurora-hello': auroraHello,
  'aurora-love': auroraLove,
  'aurora-laugh': auroraLaugh,
  'aurora-wow': auroraWow,
  'aurora-sad': auroraSad,
  'aurora-fire': auroraFire,
  'aurora-like': auroraLike,
  'aurora-party': auroraParty,
  'aurora-sleep': auroraSleep,
  'aurora-thanks': auroraThanks,
  'aurora2-01': aurora201,
  'aurora2-02': aurora202,
  'aurora2-03': aurora203,
  'aurora2-04': aurora204,
  'aurora2-05': aurora205,
  'aurora2-06': aurora206,
  'aurora2-07': aurora207,
  'aurora2-08': aurora208,
  'aurora2-09': aurora209,
};

export function stickerImage(id: string): ImageSourcePropType | undefined {
  return STICKER_IMAGES[id];
}

export { STICKER_PACKS, findSticker };
export type { StickerDef };
