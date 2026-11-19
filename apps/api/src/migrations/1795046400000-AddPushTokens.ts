import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Push-токены устройств.
 *
 * `token` уникален глобально — это и есть механизм перепривязки при смене
 * аккаунта на телефоне: новая регистрация обновляет userId существующей
 * строки, а не создаёт вторую. `userId` индексирован: отправка забирает
 * все устройства пользователя одним запросом.
 */
export class AddPushTokens1795046400000 implements MigrationInterface {
  name = 'AddPushTokens1795046400000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TYPE "public"."push_tokens_platform_enum" AS ENUM('ios', 'android', 'web')`,
    );
    await queryRunner.query(
      `CREATE TABLE "push_tokens" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "userId" uuid NOT NULL, "token" character varying(4096) NOT NULL, "platform" "public"."push_tokens_platform_enum" NOT NULL, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_push_tokens" PRIMARY KEY ("id"), CONSTRAINT "UQ_push_tokens_token" UNIQUE ("token"))`,
    );
    await queryRunner.query(`CREATE INDEX "idx_push_tokens_user" ON "push_tokens" ("userId")`);
    await queryRunner.query(
      `ALTER TABLE "push_tokens" ADD CONSTRAINT "FK_push_tokens_user" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "push_tokens" DROP CONSTRAINT "FK_push_tokens_user"`);
    await queryRunner.query(`DROP INDEX "public"."idx_push_tokens_user"`);
    await queryRunner.query(`DROP TABLE "push_tokens"`);
    await queryRunner.query(`DROP TYPE "public"."push_tokens_platform_enum"`);
  }
}
