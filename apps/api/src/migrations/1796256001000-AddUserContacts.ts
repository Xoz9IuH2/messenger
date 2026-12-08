import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Контакты аккаунта (`user_contacts`).
 *
 * Мобильное приложение находит людей по телефонной книге и сохраняет их за
 * аккаунтом, чтобы те же контакты были видны в вебе и на других устройствах.
 * Составной первичный ключ (ownerId, contactId) не даёт дублей; оба внешних
 * ключа каскадно чистятся вместе с пользователем.
 */
export class AddUserContacts1796256001000 implements MigrationInterface {
  name = 'AddUserContacts1796256001000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "user_contacts" ("ownerId" uuid NOT NULL, "contactId" uuid NOT NULL, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_user_contacts" PRIMARY KEY ("ownerId", "contactId"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_user_contacts_owner" ON "user_contacts" ("ownerId")`,
    );
    await queryRunner.query(
      `ALTER TABLE "user_contacts" ADD CONSTRAINT "FK_user_contacts_owner" FOREIGN KEY ("ownerId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "user_contacts" ADD CONSTRAINT "FK_user_contacts_contact" FOREIGN KEY ("contactId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "user_contacts" DROP CONSTRAINT "FK_user_contacts_contact"`,
    );
    await queryRunner.query(
      `ALTER TABLE "user_contacts" DROP CONSTRAINT "FK_user_contacts_owner"`,
    );
    await queryRunner.query(`DROP INDEX "public"."idx_user_contacts_owner"`);
    await queryRunner.query(`DROP TABLE "user_contacts"`);
  }
}
