import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Телефон для импорта контактов: только хэш.
 * Открытый номер не хранится — в колонке sha256 в hex.
 * UNIQUE-индекс в Postgres допускает сколько угодно NULL: у пользователей,
 * которые ещё не задали телефон, конфликта нет.
 */
export class AddUserPhoneHash1792540800000 implements MigrationInterface {
  name = 'AddUserPhoneHash1792540800000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "users" ADD "phoneHash" character varying`);
    await queryRunner.query(`CREATE UNIQUE INDEX "UQ_users_phoneHash" ON "users" ("phoneHash")`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "public"."UQ_users_phoneHash"`);
    await queryRunner.query(`ALTER TABLE "users" DROP COLUMN "phoneHash"`);
  }
}
