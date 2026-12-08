import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Вложения (`attachments`). Файл лежит на диске, в БД — только метаданные и
 * относительный `url`. Строку мог создать только её владелец (`ownerId`);
 * приложить к сообщению — тоже только он. `IF NOT EXISTS` для идемпотентности
 * на локальной машине, где `DB_SYNCHRONIZE=true` мог уже создать таблицу.
 */
export class AddAttachments1796256005000 implements MigrationInterface {
  name = 'AddAttachments1796256005000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE IF NOT EXISTS "attachments" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "ownerId" uuid NOT NULL, "url" character varying(255) NOT NULL, "name" character varying(255) NOT NULL, "size" integer NOT NULL, "mime" character varying(128) NOT NULL, "width" integer, "height" integer, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_attachments" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "idx_attachments_owner" ON "attachments" ("ownerId")`,
    );
    await queryRunner.query(
      `ALTER TABLE "attachments" ADD CONSTRAINT "FK_attachments_owner" FOREIGN KEY ("ownerId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "attachments" DROP CONSTRAINT IF EXISTS "FK_attachments_owner"`,
    );
    await queryRunner.query(`DROP INDEX IF EXISTS "public"."idx_attachments_owner"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "attachments"`);
  }
}
