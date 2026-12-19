import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Фаза 5: статусы сообщений (доставлено/прочитано) и настройки чата (закреп/мут).
 * - deliveredAt/readAt на сообщениях: null = ещё не произошло.
 * - pinnedAt/muted на участнике чата: личные настройки пользователя.
 */
export class AddMessageStatusesAndRoomSettings1796256008000 implements MigrationInterface {
  name = 'AddMessageStatusesAndRoomSettings1796256008000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "messages" ADD "deliveredAt" TIMESTAMP WITH TIME ZONE`,
    );
    await queryRunner.query(
      `ALTER TABLE "messages" ADD "readAt" TIMESTAMP WITH TIME ZONE`,
    );
    await queryRunner.query(
      `ALTER TABLE "room_members" ADD "pinnedAt" TIMESTAMP WITH TIME ZONE`,
    );
    await queryRunner.query(
      `ALTER TABLE "room_members" ADD "muted" boolean NOT NULL DEFAULT false`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "room_members" DROP COLUMN "muted"`);
    await queryRunner.query(`ALTER TABLE "room_members" DROP COLUMN "pinnedAt"`);
    await queryRunner.query(`ALTER TABLE "messages" DROP COLUMN "readAt"`);
    await queryRunner.query(`ALTER TABLE "messages" DROP COLUMN "deliveredAt"`);
  }
}
