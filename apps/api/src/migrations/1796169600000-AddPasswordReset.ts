import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Восстановление пароля по email.
 *
 * У `users` появляются email/emailLower и tokenVersion:
 * - email необязателен, поэтому старые аккаунты не ломаются;
 * - UNIQUE по emailLower не даёт привязать один ящик к двум аккаунтам
 *   (NULL-ы уникальность не нарушают);
 * - tokenVersion увеличивается при сбросе пароля и отзывает все JWT.
 *
 * `password_reset_tokens` хранит только sha256 токена, поэтому утечка
 * таблицы не даёт готовых ссылок. Токен одноразовый и ограничен по времени.
 */
export class AddPasswordReset1796169600000 implements MigrationInterface {
  name = 'AddPasswordReset1796169600000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "users" ADD "email" character varying(254)`);
    await queryRunner.query(`ALTER TABLE "users" ADD "emailLower" character varying(254)`);
    await queryRunner.query(
      `ALTER TABLE "users" ADD "tokenVersion" integer NOT NULL DEFAULT '0'`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_users_emailLower" ON "users" ("emailLower")`,
    );

    await queryRunner.query(
      `CREATE TABLE "password_reset_tokens" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "userId" uuid NOT NULL, "tokenHash" character(64) NOT NULL, "expiresAt" TIMESTAMP WITH TIME ZONE NOT NULL, "usedAt" TIMESTAMP WITH TIME ZONE, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_password_reset_tokens" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_password_reset_tokens_tokenHash" ON "password_reset_tokens" ("tokenHash")`,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_password_reset_tokens_user" ON "password_reset_tokens" ("userId")`,
    );
    await queryRunner.query(
      `ALTER TABLE "password_reset_tokens" ADD CONSTRAINT "FK_password_reset_tokens_user" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "password_reset_tokens" DROP CONSTRAINT "FK_password_reset_tokens_user"`,
    );
    await queryRunner.query(`DROP INDEX "public"."idx_password_reset_tokens_user"`);
    await queryRunner.query(`DROP INDEX "public"."UQ_password_reset_tokens_tokenHash"`);
    await queryRunner.query(`DROP TABLE "password_reset_tokens"`);
    await queryRunner.query(`DROP INDEX "public"."UQ_users_emailLower"`);
    await queryRunner.query(`ALTER TABLE "users" DROP COLUMN "tokenVersion"`);
    await queryRunner.query(`ALTER TABLE "users" DROP COLUMN "emailLower"`);
    await queryRunner.query(`ALTER TABLE "users" DROP COLUMN "email"`);
  }
}
