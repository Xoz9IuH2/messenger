import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Групповые чаты: добавляем 'group' в enum `rooms.type`.
 * `IF NOT EXISTS` — чтобы миграция была идемпотентной (на локальной машине
 * синхронизация схемы могла уже добавить значение). Внутри транзакции
 * `ADD VALUE` допустим (Postgres 12+), так как новое значение сразу не
 * используется — только определяется.
 */
export class AddGroupRoomType1796256003000 implements MigrationInterface {
  name = 'AddGroupRoomType1796256003000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TYPE "rooms_type_enum" ADD VALUE IF NOT EXISTS 'group'`,
    );
  }

  public async down(): Promise<void> {
    // Убрать значение из enum в Postgres нельзя без пересоздания типа.
    // Откат безопасно ничего не делает: колонка не ломается, а лишнее
    // значение безвредно.
  }
}
