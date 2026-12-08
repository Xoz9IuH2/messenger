import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Вход по QR-коду («телефон → веб»).
 *
 * `qr_login_challenges` хранит только sha256 от `code` (попадает в QR) и
 * `secret` (остаётся у браузера): из утечки таблицы нельзя ни подтвердить
 * вход, ни забрать готовый токен. Код одноразовый (`usedAt`) и ограничен
 * по времени (`expiresAt`).
 */
export class AddQrLogin1796256000000 implements MigrationInterface {
  name = 'AddQrLogin1796256000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "qr_login_challenges" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "codeHash" character(64) NOT NULL, "secretHash" character(64) NOT NULL, "userId" uuid, "approvedAt" TIMESTAMP WITH TIME ZONE, "usedAt" TIMESTAMP WITH TIME ZONE, "expiresAt" TIMESTAMP WITH TIME ZONE NOT NULL, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_qr_login_challenges" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_qr_login_challenges_codeHash" ON "qr_login_challenges" ("codeHash")`,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_qr_login_challenges_expires" ON "qr_login_challenges" ("expiresAt")`,
    );
    await queryRunner.query(
      `ALTER TABLE "qr_login_challenges" ADD CONSTRAINT "FK_qr_login_challenges_user" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "qr_login_challenges" DROP CONSTRAINT "FK_qr_login_challenges_user"`,
    );
    await queryRunner.query(`DROP INDEX "public"."idx_qr_login_challenges_expires"`);
    await queryRunner.query(`DROP INDEX "public"."UQ_qr_login_challenges_codeHash"`);
    await queryRunner.query(`DROP TABLE "qr_login_challenges"`);
  }
}
