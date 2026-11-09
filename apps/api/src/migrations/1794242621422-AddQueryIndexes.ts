import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Индексы под реальные запросы API (см. scripts/explain.mjs).
 *
 * `messages(roomId, createdAt)` и `room_members(userId)` уже созданы в
 * InitialSchema — их не дублируем. Здесь только то, чего не хватало:
 *
 * - users.usernameLower LIKE '%...%' — поиск людей. B-tree для infix-LIKE
 *   бесполезен, нужен trigram GIN (pg_trgm).
 * - rooms.type — поиск общей комнаты general при старте и создании пользователя.
 * - room_members(roomId, joinedAt) — список участников чата без сортировки
 *   всей выборки по joinedAt (PK покрывает только roomId + userId).
 */
export class AddQueryIndexes1794242621422 implements MigrationInterface {
  name = 'AddQueryIndexes1794242621422';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // pg_trgm — trusted extension, обычно её может создать владелец БД.
    await queryRunner.query(`CREATE EXTENSION IF NOT EXISTS pg_trgm`);

    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "idx_users_username_lower_trgm" ON "users" USING gin ("usernameLower" gin_trgm_ops)`,
    );
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "idx_rooms_type" ON "rooms" ("type")`);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "idx_room_members_room_joined" ON "room_members" ("roomId", "joinedAt")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "public"."idx_room_members_room_joined"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "public"."idx_rooms_type"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "public"."idx_users_username_lower_trgm"`);
    // pg_trgm не удаляем: расширение может использоваться другими запросами.
  }
}
