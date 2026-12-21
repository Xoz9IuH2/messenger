import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Аватары пользователей и «удалить у себя».
 *
 * - users.avatarUrl — относительный путь `/uploads/...` или NULL.
 * - message_hidden — какие сообщения пользователь скрыл только у себя:
 *   строка (messageId, userId). Само сообщение остаётся в чате для остальных.
 *
 * `IF NOT EXISTS` — для идемпотентности на локальной машине с DB_SYNCHRONIZE=true.
 */
export class AddAvatarsAndMessageHidden1796256010000 implements MigrationInterface {
  name = 'AddAvatarsAndMessageHidden1796256010000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "avatarUrl" character varying(255)`,
    );
    await queryRunner.query(
      `CREATE TABLE IF NOT EXISTS "message_hidden" (
        "messageId" uuid NOT NULL,
        "userId" uuid NOT NULL,
        "hiddenAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_message_hidden" PRIMARY KEY ("messageId", "userId"),
        CONSTRAINT "FK_message_hidden_message" FOREIGN KEY ("messageId") REFERENCES "messages"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
        CONSTRAINT "FK_message_hidden_user" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION
      )`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "idx_message_hidden_user" ON "message_hidden" ("userId")`,
    );
    // Снимок медиа-подсказки цитаты: чтобы в превью ответа было видно,
    // что цитируется фото/видео/голосовое/стикер, а не только подпись.
    await queryRunner.query(
      `ALTER TABLE "messages" ADD COLUMN IF NOT EXISTS "replyToAttachmentKind" character varying(16)`,
    );
    await queryRunner.query(
      `ALTER TABLE "messages" ADD COLUMN IF NOT EXISTS "replyToAttachmentMime" character varying(128)`,
    );
    await queryRunner.query(
      `ALTER TABLE "messages" ADD COLUMN IF NOT EXISTS "replyToAttachmentName" character varying(255)`,
    );
    await queryRunner.query(
      `ALTER TABLE "messages" ADD COLUMN IF NOT EXISTS "replyToStickerId" character varying(64)`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "messages" DROP COLUMN IF EXISTS "replyToStickerId"`,
    );
    await queryRunner.query(
      `ALTER TABLE "messages" DROP COLUMN IF EXISTS "replyToAttachmentName"`,
    );
    await queryRunner.query(
      `ALTER TABLE "messages" DROP COLUMN IF EXISTS "replyToAttachmentMime"`,
    );
    await queryRunner.query(
      `ALTER TABLE "messages" DROP COLUMN IF EXISTS "replyToAttachmentKind"`,
    );
    await queryRunner.query(`DROP TABLE IF EXISTS "message_hidden"`);
    await queryRunner.query(
      `ALTER TABLE "users" DROP COLUMN IF EXISTS "avatarUrl"`,
    );
  }
}
