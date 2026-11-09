/**
 * EXPLAIN ANALYZE по горячим запросам API: пользователи, комнаты, участники,
 * история сообщений и последнее сообщение для списка чатов.
 *
 * Запуск (нужен реальный DATABASE_URL, лучше на данных, а не на пустой базе):
 *   pnpm --filter @messenger/api explain
 *   DATABASE_URL=postgresql://... node apps/api/scripts/explain.mjs
 *
 * Скрипт только читает данные: все запросы — SELECT. Если в базе нет строк,
 * EXPLAIN всё равно покажет структуру плана, но без реальной стоимости.
 */
import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { config as loadDotenv } from 'dotenv';
import pg from 'pg';

const scriptDir = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(scriptDir, '../../..');
const apiRoot = resolve(scriptDir, '..');

// Та же логика, что в src/data-source.ts: корневой .env, затем apps/api/.env.
for (const envFile of [
  resolve(repoRoot, '.env'),
  resolve(apiRoot, '.env'),
  resolve(process.cwd(), '.env'),
]) {
  if (existsSync(envFile)) {
    loadDotenv({ path: envFile });
  }
}

if (!process.env.DATABASE_URL) {
  console.error('DATABASE_URL обязателен (корневой .env или apps/api/.env)');
  process.exit(1);
}

const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();

try {
  const user = await client.query(
    `SELECT id, "usernameLower" FROM users ORDER BY "createdAt" LIMIT 1`,
  );
  const room = await client.query(`SELECT id FROM rooms ORDER BY "createdAt" LIMIT 1`);
  const roomIds = await client.query(`SELECT id FROM rooms ORDER BY "createdAt" LIMIT 20`);
  const phone = await client.query(
    `SELECT "phoneHash" FROM users WHERE "phoneHash" IS NOT NULL LIMIT 1`,
  );

  const userId = user.rows[0]?.id ?? '00000000-0000-0000-0000-000000000000';
  const usernameLower = user.rows[0]?.usernameLower ?? 'nobody';
  const roomId = room.rows[0]?.id ?? '00000000-0000-0000-0000-000000000000';
  const ids = roomIds.rows.map((row) => row.id);
  const phoneHash = phone.rows[0]?.phoneHash ?? '0'.repeat(64);

  const queries = [
    {
      name: 'users: точный поиск по usernameLower',
      sql: `SELECT id, username FROM users WHERE "usernameLower" = $1 LIMIT 1`,
      params: [usernameLower],
    },
    {
      name: 'users: поиск людей LIKE %q% (usernameLower)',
      sql: `SELECT id, username FROM users
            WHERE "usernameLower" LIKE $1 ESCAPE '\\'
              AND id <> $2
            ORDER BY "usernameLower" ASC
            LIMIT 20`,
      params: [`%${process.env.EXPLAIN_SEARCH ?? 'a'}%`, userId],
    },
    {
      name: 'users: импорт контактов по phoneHash IN (...)',
      sql: `SELECT id, username FROM users
            WHERE "phoneHash" IN ($1)
              AND id <> $2
            ORDER BY "usernameLower" ASC
            LIMIT 1000`,
      params: [phoneHash, userId],
    },
    {
      name: 'rooms: список моих комнат — шаг 1, room_members по userId',
      sql: `SELECT "roomId" FROM room_members WHERE "userId" = $1`,
      params: [userId],
    },
    {
      name: 'rooms: список моих комнат — шаг 2, rooms по id',
      sql: `SELECT * FROM rooms
            WHERE id = ANY($1::uuid[])
              AND "deletedAt" IS NULL`,
      params: [ids],
    },
    {
      name: 'rooms: поиск общей комнаты general',
      sql: `SELECT * FROM rooms
            WHERE type = 'general'
              AND "deletedAt" IS NULL
            LIMIT 1`,
      params: [],
    },
    {
      name: 'room_members: участники комнаты по joinedAt',
      sql: `SELECT rm.*, u.username
            FROM room_members rm
            JOIN users u ON u.id = rm."userId"
            WHERE rm."roomId" = $1
            ORDER BY rm."joinedAt" ASC`,
      params: [roomId],
    },
    {
      name: 'messages: история комнаты (createdAt DESC, before)',
      sql: `SELECT m.*, u.username
            FROM messages m
            LEFT JOIN users u ON u.id = m."authorId"
            WHERE m."roomId" = $1
              AND m."deletedAt" IS NULL
            ORDER BY m."createdAt" DESC
            LIMIT 51`,
      params: [roomId],
    },
    {
      name: 'messages: последнее сообщение по каждой комнате (DISTINCT ON)',
      sql: `SELECT DISTINCT ON (m."roomId")
              m."id", m."roomId", m."text", m."createdAt",
              u."username" AS "authorUsername"
            FROM messages m
            LEFT JOIN users u ON u.id = m."authorId"
            WHERE m."roomId" = ANY($1::uuid[])
              AND m."deletedAt" IS NULL
            ORDER BY m."roomId" ASC, m."createdAt" DESC`,
      params: [ids],
    },
  ];

  for (const query of queries) {
    console.log(`\n=== ${query.name} ===`);
    const result = await client.query(
      `EXPLAIN (ANALYZE, BUFFERS, FORMAT TEXT) ${query.sql}`,
      query.params,
    );
    for (const row of result.rows) {
      console.log(row['QUERY PLAN']);
    }
  }
} finally {
  await client.end();
}
