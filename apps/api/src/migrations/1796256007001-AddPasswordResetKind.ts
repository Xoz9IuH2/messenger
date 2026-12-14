import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Разделяет токены сброса и смены пароля.
 *
 * 'reset'  — забыл пароль, токен выдаётся по email без входа в аккаунт
 * 'change' — меняю пароль из настроек, уже авторизован
 *
 * Отдельный признак нужен, чтобы токен смены нельзя было использовать
 * как токен сброса, и наоборот.
 */
export class AddPasswordResetKind1796256007001 implements MigrationInterface {
  name = 'AddPasswordResetKind1796256007001';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "password_reset_tokens" ADD COLUMN IF NOT EXISTS "kind" character varying(16) NOT NULL DEFAULT 'reset'`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "password_reset_tokens" DROP COLUMN IF EXISTS "kind"`,
    );
  }
}
