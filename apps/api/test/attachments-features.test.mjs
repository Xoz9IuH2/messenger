/**
 * Юнит-тесты загрузки вложений: типы, длительность, границы и размеры картинок.
 * Диск используется временный; БД заменена in-memory заглушкой репозитория.
 *
 * Запуск: pnpm --filter @messenger/api test
 * (перед этим должен быть выполнен pnpm build — тесты идут по dist).
 */
import 'reflect-metadata';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BadRequestException } from '@nestjs/common';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { AttachmentKind, Limits } from '@messenger/shared';
import { AttachmentsService } from '../dist/modules/attachments/attachments.service.js';

function createService() {
  const store = [];
  let nextId = 0;
  const service = new AttachmentsService({
    create(values) {
      return { id: `row-${++nextId}`, ...values };
    },
    async save(row) {
      if (!store.includes(row)) store.push(row);
      return row;
    },
  });
  return { service, store };
}

/** Временный UPLOAD_DIR, чтобы тесты не писали в рабочую папку API. */
async function withTempDir(run) {
  const dir = await mkdtemp(join(tmpdir(), 'aurora-upload-'));
  process.env.UPLOAD_DIR = dir;
  try {
    return await run(dir);
  } finally {
    delete process.env.UPLOAD_DIR;
    await rm(dir, { recursive: true, force: true });
  }
}

const bytes = (value) => Buffer.from(value).toString('base64');

test('голосовое должно быть аудиофайлом', async () => {
  const { service, store } = createService();

  await assert.rejects(
    service.save('u1', {
      name: 'pic.png',
      mime: 'image/png',
      data: bytes('picture'),
      kind: 'voice',
    }),
    BadRequestException,
  );
  assert.equal(store.length, 0);
});

test('голосовое длиннее лимита отклоняется', async () => {
  const { service } = createService();

  await assert.rejects(
    service.save('u1', {
      name: 'voice.m4a',
      mime: 'audio/mp4',
      data: bytes('voice'),
      kind: 'voice',
      durationMs: Limits.voiceMaxDurationMs + 1,
    }),
    BadRequestException,
  );
});

test('общая длительность аудио/видео ограничена часом', async () => {
  const { service } = createService();

  await assert.rejects(
    service.save('u1', {
      name: 'film.mp4',
      mime: 'video/mp4',
      data: bytes('video'),
      durationMs: Limits.attachmentDurationMaxMs + 1,
    }),
    BadRequestException,
  );
});

test('изображение сохраняется с размерами, голосовое — с типом и длительностью', async () => {
  await withTempDir(async (dir) => {
    const { service, store } = createService();

    const png = Buffer.alloc(24);
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(png, 0);
    png.write('IHDR', 12);
    png.writeUInt32BE(640, 16);
    png.writeUInt32BE(480, 20);

    const image = await service.save('u1', {
      name: 'photo.png',
      mime: 'image/png',
      data: png.toString('base64'),
    });
    assert.equal(image.kind, AttachmentKind.File);
    assert.equal(image.durationMs, null);
    assert.equal(image.width, 640);
    assert.equal(image.height, 480);
    assert.equal(image.size, png.length);
    assert.ok(image.url.startsWith('/uploads/'));

    const voice = await service.save('u1', {
      name: 'voice.m4a',
      mime: 'audio/mp4',
      data: `data:audio/mp4;base64,${bytes('voice')}`,
      kind: 'voice',
      durationMs: 1500,
    });
    assert.equal(voice.kind, AttachmentKind.Voice);
    assert.equal(voice.durationMs, 1500);
    assert.equal(voice.width, null);
    assert.equal(voice.height, null);

    assert.equal(store.length, 2);
    assert.equal((await readFile(join(dir, image.url.slice('/uploads/'.length)))).length, png.length);
  });
});
