import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import {
  AttachmentKind,
  Limits,
  type AttachmentKind as SharedAttachmentKind,
  type Attachment as SharedAttachment,
} from '@messenger/shared';
import { Repository } from 'typeorm';
import { Attachment } from './attachment.entity.js';
import type { UploadAttachmentDto } from './attachments.dto.js';
import { readImageDimensions } from './image-dimensions.js';
import { UPLOAD_URL_PREFIX, uploadDir } from './upload-paths.js';

/**
 * Расширения по MIME — когда исходное имя без расширения (или расширение
 * не распознано). Карта намеренно широкая: чат принимает фото, видео, музыку,
 * голосовые и произвольные документы.
 */
const MIME_EXTENSION: Record<string, string> = {
  // Изображения
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/gif': '.gif',
  'image/webp': '.webp',
  'image/avif': '.avif',
  'image/bmp': '.bmp',
  'image/heic': '.heic',
  'image/heif': '.heif',
  'image/tiff': '.tiff',
  // Видео
  'video/mp4': '.mp4',
  'video/webm': '.webm',
  'video/quicktime': '.mov',
  'video/x-matroska': '.mkv',
  'video/x-msvideo': '.avi',
  'video/3gpp': '.3gp',
  'video/ogg': '.ogv',
  'video/mpeg': '.mpeg',
  // Аудио
  'audio/mpeg': '.mp3',
  'audio/mp3': '.mp3',
  'audio/mp4': '.m4a',
  'audio/m4a': '.m4a',
  'audio/x-m4a': '.m4a',
  'audio/aac': '.aac',
  'audio/ogg': '.ogg',
  'audio/opus': '.opus',
  'audio/wav': '.wav',
  'audio/x-wav': '.wav',
  'audio/wave': '.wav',
  'audio/webm': '.webm',
  'audio/flac': '.flac',
  'audio/x-flac': '.flac',
  'audio/3gpp': '.3gp',
  'audio/amr': '.amr',
  'application/ogg': '.ogg',
  // Документы и архивы
  'application/pdf': '.pdf',
  'text/plain': '.txt',
  'text/csv': '.csv',
  'application/json': '.json',
  'application/rtf': '.rtf',
  'application/msword': '.doc',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': '.docx',
  'application/vnd.ms-excel': '.xls',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': '.xlsx',
  'application/vnd.ms-powerpoint': '.ppt',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation': '.pptx',
  'application/zip': '.zip',
  'application/x-zip-compressed': '.zip',
  'application/x-rar-compressed': '.rar',
  'application/vnd.rar': '.rar',
  'application/x-7z-compressed': '.7z',
  'application/gzip': '.gz',
  'application/x-tar': '.tar',
  'application/octet-stream': '.bin',
};

@Injectable()
export class AttachmentsService {
  constructor(
    @InjectRepository(Attachment)
    private readonly attachments: Repository<Attachment>,
  ) {}

  /** Сохранить файл на диск и завести запись. Вернуть метаданные клиенту. */
  async save(ownerId: string, dto: UploadAttachmentDto): Promise<SharedAttachment> {
    const buffer = decodeBase64(dto.data);
    if (buffer.length === 0) {
      throw new BadRequestException('Файл пустой');
    }
    if (buffer.length > Limits.attachmentMaxBytes) {
      throw new BadRequestException('Файл слишком большой');
    }

    const mime = normalizeMime(dto.mime);
    if (!mime) {
      throw new BadRequestException('Некорректный тип файла');
    }

    const kind = resolveKind(dto.kind);
    if (kind === AttachmentKind.Voice && !isAudioMime(mime)) {
      throw new BadRequestException('Голосовое сообщение должно быть аудиофайлом');
    }

    const durationMs = resolveDuration(dto.durationMs, kind);
    const dimensions = mime.startsWith('image/') ? readImageDimensions(buffer) : null;

    const id = randomUUID();
    const filename = `${id}${extensionFor(dto.name, mime)}`;
    const dir = uploadDir();
    await mkdir(dir, { recursive: true });
    await writeFile(join(dir, filename), buffer);

    const attachment = this.attachments.create({
      id,
      ownerId,
      url: `${UPLOAD_URL_PREFIX}${filename}`,
      name: sanitizeName(dto.name),
      size: buffer.length,
      mime,
      width: dimensions?.width ?? null,
      height: dimensions?.height ?? null,
      kind,
      durationMs,
    });
    await this.attachments.save(attachment);
    return attachmentToShared(attachment);
  }
}

/** Единый маппер сущности вкладки в общий контракт (используется и в messages). */
export function attachmentToShared(attachment: Attachment): SharedAttachment {
  return {
    id: attachment.id,
    url: attachment.url,
    name: attachment.name,
    size: attachment.size,
    mime: attachment.mime,
    width: attachment.width,
    height: attachment.height,
    kind: attachment.kind ?? AttachmentKind.File,
    durationMs: attachment.durationMs ?? null,
  };
}

function resolveKind(kind: UploadAttachmentDto['kind']): SharedAttachmentKind {
  if (kind === undefined || kind === null) {
    return AttachmentKind.File;
  }
  if (kind !== AttachmentKind.File && kind !== AttachmentKind.Voice) {
    throw new BadRequestException('Неизвестный тип вложения');
  }
  return kind;
}

function isAudioMime(mime: string): boolean {
  return mime.startsWith('audio/') || mime === 'application/ogg';
}

function resolveDuration(
  value: number | undefined | null,
  kind: SharedAttachmentKind,
): number | null {
  if (value === undefined || value === null) {
    return null;
  }
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new BadRequestException('Некорректная длительность вложения');
  }
  const rounded = Math.round(value);
  if (rounded <= 0) {
    throw new BadRequestException('Некорректная длительность вложения');
  }
  if (rounded > Limits.attachmentDurationMaxMs) {
    throw new BadRequestException('Слишком длинное аудио или видео');
  }
  if (kind === AttachmentKind.Voice && rounded > Limits.voiceMaxDurationMs) {
    const minutes = Math.round(Limits.voiceMaxDurationMs / 60_000);
    throw new BadRequestException(`Голосовое сообщение не может быть длиннее ${minutes} минут`);
  }
  return rounded;
}

function normalizeMime(input: string): string {
  const base = input.split(';')[0]?.trim().toLowerCase() ?? '';
  return /^[a-z0-9][a-z0-9!#$&^_.+-]*\/[a-z0-9][a-z0-9!#$&^_.+-]*$/.test(base) ? base : '';
}

function sanitizeName(name: string): string {
  return name.replace(/[\\/]/g, '_').slice(0, 255) || 'file';
}

function extensionFor(name: string, mime: string): string {
  const match = /\.([a-z0-9]{1,10})$/i.exec(name);
  if (match) {
    return `.${match[1].toLowerCase()}`;
  }
  return MIME_EXTENSION[mime] ?? '.bin';
}

/** Декодирует base64 (с необязательным префиксом data-URL) и ругается на мусор. */
function decodeBase64(input: string): Buffer {
  const marker = input.indexOf('base64,');
  const raw = marker >= 0 ? input.slice(marker + 7) : input;
  const cleaned = raw.replace(/\s+/g, '');
  if (!cleaned || !/^[A-Za-z0-9+/]+={0,2}$/.test(cleaned)) {
    throw new BadRequestException('Некорректные данные файла');
  }
  return Buffer.from(cleaned, 'base64');
}
