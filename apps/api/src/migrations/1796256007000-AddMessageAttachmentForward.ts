import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Вложение и пересылка у сообщения. `attachmentId` ссылается на `attachments`
 * (при удалении вложения поле обнуляется). Пара `forwardedFrom*` хранит снимок
 * источника, чтобы подпись «переслано от» не пропала после удаления оригинала.
 * `IF NOT EXISTS` / `IF EXISTS` — на случай `DB_SYNCHRONIZE=true`.
 */
export class AddMessageAttachmentForward1796256007000 implements MigrationInterface {
  name = 'AddMessageAttachmentForward1796256007000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "messages" ADD COLUMN IF NOT EXISTS "attachmentId" uuid`,
    );
    await queryRunner.query(
      `ALTER TABLE "messages" ADD COLUMN IF NOT EXISTS "forwardedFromId" uuid`,
    );
    await queryRunner.query(
      `ALTER TABLE "messages" ADD COLUMN IF NOT EXISTS "forwardedFromAuthorUsername" character varying(64)`,
    );
    await queryRunner.query(
      `ALTER TABLE "messages" ADD CONSTRAINT "FK_messages_attachment" FOREIGN KEY ("attachmentId") REFERENCES "attachments"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "messages" DROP CONSTRAINT IF EXISTS "FK_messages_attachment"`,
    );
    await queryRunner.query(
      `ALTER TABLE "messages" DROP COLUMN IF EXISTS "forwardedFromAuthorUsername"`,
    );
    await queryRunner.query(
      `ALTER TABLE "messages" DROP COLUMN IF EXISTS "forwardedFromId"`,
    );
    await queryRunner.query(
      `ALTER TABLE "messages" DROP COLUMN IF EXISTS "attachmentId"`,
    );
  }
}
