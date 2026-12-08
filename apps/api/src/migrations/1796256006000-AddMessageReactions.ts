import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Реакции на сообщения (`message_reactions`). Одна строка — одна реакция одного
 * пользователя одним эмодзи; уникальность (messageId, userId, emoji) не даёт
 * поставить одну и ту же реакцию дважды. Всё каскадно чистится вместе с
 * сообщением и пользователем. `IF NOT EXISTS` — на случай `DB_SYNCHRONIZE=true`.
 */
export class AddMessageReactions1796256006000 implements MigrationInterface {
  name = 'AddMessageReactions1796256006000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE IF NOT EXISTS "message_reactions" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "messageId" uuid NOT NULL, "userId" uuid NOT NULL, "emoji" character varying(16) NOT NULL, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_message_reactions" PRIMARY KEY ("id"), CONSTRAINT "uq_message_reactions" UNIQUE ("messageId", "userId", "emoji"))`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "idx_message_reactions_message" ON "message_reactions" ("messageId")`,
    );
    await queryRunner.query(
      `ALTER TABLE "message_reactions" ADD CONSTRAINT "FK_message_reactions_message" FOREIGN KEY ("messageId") REFERENCES "messages"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "message_reactions" ADD CONSTRAINT "FK_message_reactions_user" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "message_reactions" DROP CONSTRAINT IF EXISTS "FK_message_reactions_user"`,
    );
    await queryRunner.query(
      `ALTER TABLE "message_reactions" DROP CONSTRAINT IF EXISTS "FK_message_reactions_message"`,
    );
    await queryRunner.query(`DROP INDEX IF EXISTS "public"."idx_message_reactions_message"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "message_reactions"`);
  }
}
