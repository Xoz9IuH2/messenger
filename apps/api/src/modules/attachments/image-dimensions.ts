/**
 * Минимальный парсер размеров изображений без внешних зависимостей.
 *
 * Поддерживает PNG, JPEG, GIF, WebP и BMP — их чаще всего отправляют в чат.
 * Если формат не распознан (например, AVIF/HEIC), возвращаем null: сообщение
 * всё равно отправится, просто клиент отрисует картинку без заранее известных
 * пропорций.
 */
export interface ImageDimensions {
  width: number;
  height: number;
}

export function readImageDimensions(buffer: Buffer): ImageDimensions | null {
  const parsed =
    readPng(buffer) ??
    readGif(buffer) ??
    readJpeg(buffer) ??
    readWebp(buffer) ??
    readBmp(buffer);
  if (!parsed) {
    return null;
  }
  if (!isSane(parsed.width) || !isSane(parsed.height)) {
    return null;
  }
  return parsed;
}

function isSane(value: number): boolean {
  return Number.isFinite(value) && value > 0 && value <= 100_000;
}

function readPng(buf: Buffer): ImageDimensions | null {
  if (buf.length < 24) return null;
  if (
    buf[0] !== 0x89 ||
    buf[1] !== 0x50 ||
    buf[2] !== 0x4e ||
    buf[3] !== 0x47 ||
    buf[4] !== 0x0d ||
    buf[5] !== 0x0a ||
    buf[6] !== 0x1a ||
    buf[7] !== 0x0a
  ) {
    return null;
  }
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

function readGif(buf: Buffer): ImageDimensions | null {
  if (buf.length < 10) return null;
  const signature = buf.toString('ascii', 0, 6);
  if (signature !== 'GIF87a' && signature !== 'GIF89a') return null;
  return { width: buf.readUInt16LE(6), height: buf.readUInt16LE(8) };
}

function readJpeg(buf: Buffer): ImageDimensions | null {
  if (buf.length < 4 || buf[0] !== 0xff || buf[1] !== 0xd8) return null;
  let offset = 2;
  while (offset + 1 < buf.length) {
    if (buf[offset] !== 0xff) {
      offset += 1;
      continue;
    }
    // Пропускаем байты-заполнители 0xFF перед маркером.
    while (offset < buf.length && buf[offset] === 0xff) offset += 1;
    if (offset >= buf.length) break;
    const marker = buf[offset];
    offset += 1;

    // Маркеры без сегмента длины.
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue;
    if (marker === 0xd9 || marker === 0xda) break; // конец файла или начало сжатых данных
    if (offset + 1 >= buf.length) break;

    const segmentLength = buf.readUInt16BE(offset);
    if (segmentLength < 2) break;

    const isSof =
      (marker >= 0xc0 && marker <= 0xc3) ||
      (marker >= 0xc5 && marker <= 0xc7) ||
      (marker >= 0xc9 && marker <= 0xcb) ||
      (marker >= 0xcd && marker <= 0xcf);
    if (isSof) {
      if (offset + 7 > buf.length) break;
      const height = buf.readUInt16BE(offset + 3);
      const width = buf.readUInt16BE(offset + 5);
      return { width, height };
    }
    offset += segmentLength;
  }
  return null;
}

function readWebp(buf: Buffer): ImageDimensions | null {
  if (buf.length < 30) return null;
  if (buf.toString('ascii', 0, 4) !== 'RIFF' || buf.toString('ascii', 8, 12) !== 'WEBP') {
    return null;
  }
  const chunk = buf.toString('ascii', 12, 16);
  if (chunk === 'VP8X') {
    const width = 1 + (buf[24] | (buf[25] << 8) | (buf[26] << 16));
    const height = 1 + (buf[27] | (buf[28] << 8) | (buf[29] << 16));
    return { width, height };
  }
  if (chunk === 'VP8L') {
    if (buf[20] !== 0x2f) return null;
    const bits = buf.readUInt32LE(21);
    const width = (bits & 0x3fff) + 1;
    const height = ((bits >> 14) & 0x3fff) + 1;
    return { width, height };
  }
  if (chunk === 'VP8 ') {
    // Ключевой кадр: 3 байта frame tag, затем стартовый код 9d 01 2a.
    if (buf[23] !== 0x9d || buf[24] !== 0x01 || buf[25] !== 0x2a) return null;
    const width = buf.readUInt16LE(26) & 0x3fff;
    const height = buf.readUInt16LE(28) & 0x3fff;
    return { width, height };
  }
  return null;
}

function readBmp(buf: Buffer): ImageDimensions | null {
  if (buf.length < 26 || buf[0] !== 0x42 || buf[1] !== 0x4d) return null;
  const dibSize = buf.readUInt32LE(14);
  if (dibSize === 12) {
    return { width: buf.readUInt16LE(18), height: buf.readUInt16LE(20) };
  }
  if (buf.length < 26) return null;
  return {
    width: Math.abs(buf.readInt32LE(18)),
    height: Math.abs(buf.readInt32LE(22)),
  };
}
