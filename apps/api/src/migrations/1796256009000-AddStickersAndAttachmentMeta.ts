import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Стикеры и расширенные метаданные вложений.
 * - `messages.stickerId` — id стикера из общего реестра `@messenger/shared`
 *   (null, если сообщение не стикер).
 * - `attachments.kind` — `file` (обычный файл) или `voice` (голосовое).
 * - `attachments.durationMs` — длительность аудио/голосового в миллисекундах.
 *
 * `IF NOT EXISTS` — для идемпотентности на локальной машине, где
 * `DB_SYNCHRONIZE=true` мог уже создать колонки.
 */
export class AddStickersAndAttachmentMeta1796256009000 implements MigrationInterface {
  name = 'AddStickersAndAttachmentMeta1796256009000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "messages" ADD COLUMN IF NOT EXISTS "stickerId" character varying(64)`,
    );
    await queryRunner.query(
      `ALTER TABLE "attachments" ADD COLUMN IF NOT EXISTS "kind" character varying(16) NOT NULL DEFAULT 'file'`,
    );
    await queryRunner.query(
      `ALTER TABLE "attachments" ADD COLUMN IF NOT EXISTS "durationMs" integer`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "attachments" DROP COLUMN IF EXISTS "durationMs"`,
    );
    await queryRunner.query(
      `ALTER TABLE "attachments" DROP COLUMN IF EXISTS "kind"`,
    );
    await queryRunner.query(
      `ALTER TABLE "messages" DROP COLUMN IF EXISTS "stickerId"`,
    );
  }
}
