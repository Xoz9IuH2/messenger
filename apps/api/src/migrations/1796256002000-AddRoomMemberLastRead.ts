import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Точка отсчёта непрочитанных: у каждого участника чата храним, когда он
 * последний раз читал чат. NULL — не читал ни разу; тогда непрочитанным
 * считается всё после `joinedAt`.
 */
export class AddRoomMemberLastRead1796256002000 implements MigrationInterface {
  name = 'AddRoomMemberLastRead1796256002000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "room_members" ADD "lastReadAt" TIMESTAMP WITH TIME ZONE`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "room_members" DROP COLUMN "lastReadAt"`,
    );
  }
}
