import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { Limits, type Attachment as SharedAttachment } from '@messenger/shared';
import { Repository } from 'typeorm';
import { Attachment } from './attachment.entity.js';
import type { UploadAttachmentDto } from './attachments.dto.js';
import { UPLOAD_URL_PREFIX, uploadDir } from './upload-paths.js';

/** Расширения по MIME — когда исходное имя без расширения. */
const MIME_EXTENSION: Record<string, string> = {
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'image/gif': '.gif',
  'image/webp': '.webp',
  'application/pdf': '.pdf',
  'text/plain': '.txt',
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

    const id = randomUUID();
    const filename = `${id}${extensionFor(dto.name, dto.mime)}`;
    const dir = uploadDir();
    await mkdir(dir, { recursive: true });
    await writeFile(join(dir, filename), buffer);

    const attachment = this.attachments.create({
      id,
      ownerId,
      url: `${UPLOAD_URL_PREFIX}${filename}`,
      name: sanitizeName(dto.name),
      size: buffer.length,
      mime: dto.mime,
      width: null,
      height: null,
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
  };
}

function sanitizeName(name: string): string {
  return name.replace(/[\\/]/g, '_').slice(0, 255) || 'file';
}

function extensionFor(name: string, mime: string): string {
  const match = /\.([a-z0-9]{1,8})$/i.exec(name);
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
