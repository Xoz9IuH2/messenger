import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Ответы на сообщения: храним и ссылку на исходное сообщение, и снимок
 * (автор + текст), чтобы цитата не ломалась после редактирования или удаления
 * исходного сообщения. `IF NOT EXISTS` — для идемпотентности на локальной
 * машине, где `DB_SYNCHRONIZE=true` мог уже создать эти колонки.
 */
export class AddMessageReply1796256004000 implements MigrationInterface {
  name = 'AddMessageReply1796256004000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "messages" ADD COLUMN IF NOT EXISTS "replyToId" uuid`,
    );
    await queryRunner.query(
      `ALTER TABLE "messages" ADD COLUMN IF NOT EXISTS "replyToAuthorUsername" character varying(64)`,
    );
    await queryRunner.query(
      `ALTER TABLE "messages" ADD COLUMN IF NOT EXISTS "replyToText" text`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "messages" DROP COLUMN IF EXISTS "replyToText"`,
    );
    await queryRunner.query(
      `ALTER TABLE "messages" DROP COLUMN IF EXISTS "replyToAuthorUsername"`,
    );
    await queryRunner.query(
      `ALTER TABLE "messages" DROP COLUMN IF EXISTS "replyToId"`,
    );
  }
}
