# Messenger — backend

Монорепозиторий бэкенда мессенджера: REST API, WebSocket-чат, PostgreSQL,
общие типы для клиентов. Фронтенд живёт отдельно и использует контракты из
`@messenger/shared`.

## Стек

- **Node.js 20+**, **pnpm 12** (workspaces)
- **NestJS 10** + TypeScript, strict mode
- **PostgreSQL 16**, TypeORM + миграции (без `synchronize` в проде)
- **Socket.IO** — сообщения и presence в реальном времени
- **class-validator** — валидация тел и query
- **@nestjs/throttler** — rate-limit чувствительных эндпоинтов
- **Firebase Cloud Messaging HTTP v1** — push (опционально, без ключей API работает)

## Структура

```text
apps/api
  src/
    modules/
      auth/      регистрация и логин, JWT
      users/     поиск людей, телефон (только хэш), импорт контактов
      rooms/     общая комната, лички, участники, удаление
      messages/  история и удаление сообщений
      chat/      Socket.IO-шлюз и presence
      push/      push-токены и отправка в FCM
      health/    GET /health
    migrations/  SQL-схема, только через миграции
    common/      JWT-guard и декоратор текущего пользователя
    config/      валидация обязательных env
  scripts/       smoke, ws-test, explain, typeorm-cli
  test/          юнит-тесты push-токенов
packages/shared  общие типы API и WebSocket для всех клиентов
deploy/          VPS, nginx, бэкапы, healthcheck, инструкция по хостингу
```

## Быстрый старт

Нужны Node.js 20+, pnpm 12 и PostgreSQL.

```bash
pnpm install

# .env в корне репозитория (apps/api/.env — запасной вариант)
cp apps/api/.env.example .env
# отредактируйте DATABASE_URL и JWT_SECRET

pnpm --filter @messenger/api migration:run
pnpm dev:api
```

API поднимется на `http://localhost:3000`, проверка живости:

```bash
curl http://localhost:3000/health
# {"ok":true}
```

## Переменные окружения

| Переменная              | Обязательна | Назначение                                          |
| ----------------------- | ----------- | --------------------------------------------------- |
| `DATABASE_URL`          | да          | строка подключения PostgreSQL                       |
| `JWT_SECRET`            | да          | подпись JWT, от 16 символов (в проде — 32+)         |
| `PORT`                  | нет         | порт API, по умолчанию `3000`                       |
| `TRUST_PROXY`           | нет         | `true` за nginx, чтобы rate-limit видел реальный IP |
| `DB_SYNCHRONIZE`        | нет         | только локально `true`; в проде `false` + миграции  |
| `DB_LOGGING`            | нет         | `true` — логировать SQL                             |
| `FIREBASE_PROJECT_ID`   | нет         | push; без него отправка выключена                   |
| `FIREBASE_CLIENT_EMAIL` | нет         | service account                                     |
| `FIREBASE_PRIVATE_KEY`  | нет         | ключ можно писать одной строкой с `\n`              |

`ConfigModule` и CLI-миграции ищут `.env` сначала в корне репозитория, затем в
`apps/api/.env`. Валидатор не даст стартовать без `DATABASE_URL` и `JWT_SECRET`.

## Скрипты

| Команда                                                | Что делает                             |
| ------------------------------------------------------ | -------------------------------------- |
| `pnpm dev:api`                                         | API в watch-режиме                     |
| `pnpm build`                                           | сборка shared и API                    |
| `pnpm lint`                                            | ESLint по всему репозиторию            |
| `pnpm test`                                            | юнит-тесты всех пакетов (нужна сборка) |
| `pnpm --filter @messenger/api smoke`                   | сквозной смоук по живому API           |
| `pnpm --filter @messenger/api ws-test alice secret123` | ручная проверка сокета                 |
| `pnpm --filter @messenger/api explain`                 | `EXPLAIN ANALYZE` горячих запросов     |
| `pnpm --filter @messenger/api migration:run`           | применить миграции                     |
| `pnpm --filter @messenger/api migration:revert`        | откатить последнюю                     |

Порядок проверки перед PR:

```bash
pnpm lint
pnpm build
pnpm test
pnpm --filter @messenger/api smoke   # API должен быть запущен
```

## API

Все приватные методы требуют `Authorization: Bearer <accessToken>`.

| Метод    | Путь                             | Назначение                                            |
| -------- | -------------------------------- | ----------------------------------------------------- |
| `POST`   | `/auth/register`                 | регистрация, сразу добавляет в `general`              |
| `POST`   | `/auth/login`                    | логин, возвращает JWT и профиль                       |
| `GET`    | `/health`                        | живость API, без токена и БД                          |
| `GET`    | `/users?q=`                      | поиск людей (от 2 символов), только `id` и `username` |
| `PATCH`  | `/users/me/phone`                | задать телефон, в БД только sha256                    |
| `POST`   | `/users/contacts`                | импорт телефонной книги по хэшам, 10 запросов/мин     |
| `GET`    | `/rooms`                         | список чатов с `peer` и `lastMessage`                 |
| `POST`   | `/rooms/direct`                  | личка по username, повторный вызов идемпотентен       |
| `GET`    | `/rooms/:id`                     | один чат                                              |
| `DELETE` | `/rooms/:id`                     | мягкое удаление (личку — любой участник)              |
| `GET`    | `/rooms/:id/members`             | участники                                             |
| `POST`   | `/rooms/:id/members`             | добавление (сейчас запрещено: личка только для двоих) |
| `DELETE` | `/rooms/:id/members/:userId`     | выход или кик владельцем                              |
| `GET`    | `/rooms/:id/messages`            | история, `limit` и `before`                           |
| `DELETE` | `/rooms/:id/messages/:messageId` | удаление автором или владельцем                       |
| `POST`   | `/push-tokens`                   | привязать/перепривязать устройство                    |
| `GET`    | `/push-tokens`                   | мои устройства без сырых токенов                      |
| `DELETE` | `/push-tokens`                   | снять только свой токен                               |

## WebSocket

Подключение: `io(API_URL, { auth: { token } })`. Без валидного JWT рукопожатие
не проходит. `authorId` всегда берётся из токена.

| Событие           | Направление      | Payload                           |
| ----------------- | ---------------- | --------------------------------- |
| `room:join`       | клиент → сервер  | `roomId` строкой или `{ roomId }` |
| `room:leave`      | клиент → сервер  | `roomId`                          |
| `message:send`    | клиент → сервер  | `SendMessagePayload`              |
| `message:new`     | сервер → комната | `Message`                         |
| `room:deleted`    | сервер → комната | `RoomDeletedPayload`              |
| `presence:update` | сервер → комната | `ChatPresencePayload`             |
| `chat:error`      | сервер → клиент  | `WsError`                         |

Вход в сокет-комнату проверяется по членству в БД. Сообщение сначала
сохраняется, потом рассылается.

## Push-токены

Таблица `push_tokens` (миграция `1795046400000-AddPushTokens`):

| Колонка     | Тип                    | Смысл                              |
| ----------- | ---------------------- | ---------------------------------- |
| `id`        | `uuid` PK              | идентификатор строки               |
| `userId`    | `uuid` FK → `users.id` | текущий владелец устройства        |
| `token`     | `varchar(4096)` UNIQUE | токен FCM/APNs, глобально уникален |
| `platform`  | enum `ios/android/web` | платформа                          |
| `createdAt` | `timestamptz`          | первая привязка                    |
| `updatedAt` | `timestamptz`          | последняя регистрация (lastSeen)   |

Пять правил поведения:

1. **Один токен — один аккаунт.** `token` уникален глобально. Если телефон
   вошёл в другой аккаунт, строка перепривязывается: старый пользователь
   больше не получает пуши на это устройство.
2. **У пользователя несколько устройств.** Телефон, планшет и веб — разные
   строки; отправка идёт во все.
3. **Повторная регистрация идемпотентна.** Тот же пользователь + тот же токен
   не создаёт дубль, а обновляет `platform` и `updatedAt`.
4. **Снять можно только свой токен.** Удаление фильтрует по `token + userId`;
   чужой токен не отвязывается и не раскрывается, ответ всегда `204`.
5. **Нет ключей Firebase — нет падения.** API стартует без FCM-конфига,
   `PushSenderService` пишет в лог, что push выключен, и работает как no-op.
   Смоук на проде не зависит от ключей.

Пример:

```bash
curl -X POST http://localhost:3000/push-tokens \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"token":"fcm-device-token-1234567890","platform":"android"}'
# 204 No Content
```

Отправка (`PushSenderService.sendToUser`) никогда не бросает наружу: ошибки
FCM логируются, мёртвые токены (404/UNREGISTERED) удаляются, бизнес-операция
продолжается.

## Присутствие (presence)

Контракт — `ChatPresencePayload` в `@messenger/shared`:

```ts
export interface ChatPresencePayload {
  roomId: string;
  userId: string;
  username: string;
  status: 'online' | 'offline';
  changedAt: string; // ISO
}
```

Событие `presence:update` (`WsEvents.Presence`).

Алгоритм на сервере (`PresenceService`, in-memory, без БД):

1. `room:join` добавляет сокет в комнату и в карту присутствия. Первый сокет
   пользователя в комнате даёт broadcast `online`.
2. Новому участнику сразу отправляется snapshot всех онлайн-участников
   комнаты — без дополнительного REST-запроса.
3. Несколько сокетов одного пользователя считаются одним присутствием:
   `online`, пока в комнате есть хотя бы один сокет.
4. `room:leave` и `disconnect` убирают сокет. После последнего `offline`
   откладывается на 3 секунды; переподключение отменяет таймер и не мигает
   статусом.
5. События уходят только в сокет-комнату, вход в которую проверен по членству.
   При `room:deleted` состояние комнаты и таймеры очищаются.

## CI

`.github/workflows/ci.yml` запускается на push в `main` и `feat/**`, а также
на PR в `main`. Шаги конкретные:

1. checkout;
2. pnpm 12.3.4;
3. Node.js 20 с кэшем pnpm;
4. `pnpm install --frozen-lockfile`;
5. `pnpm lint`;
6. `pnpm build`;
7. `pnpm --filter @messenger/shared test`;
8. `pnpm --filter @messenger/api test` — шесть тестов push-токенов;
9. `pnpm --filter @messenger/api migration:run` на чистой PostgreSQL 16;
10. запуск API, ожидание `/health` до 30 секунд и `smoke`;
11. при падении печатается лог API.

## Ветки и деплой

- `main` — стабильная ветка, только проверенный код.
- `feat/backend` — текущая работа по API; сюда идут коммиты.
- `feat/web-*`, `feat/mobile-*` — клиенты, используют `@messenger/shared`.

Инструкция по VPS, nginx, HTTPS, бэкапам и мониторингу — в
[`deploy/README.md`](deploy/README.md).
