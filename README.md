# Messenger

Монорепозиторий мессенджера: REST API и WebSocket-чат, веб-клиент, мобильное
приложение и Electron-десктоп. Общие типы клиентов — в `@messenger/shared`.

## Стек

- **Node.js 20+**, **pnpm 12** (workspaces)
- **NestJS 10** + TypeScript, strict mode — API (`apps/api`)
- **PostgreSQL 16**, TypeORM + миграции (без `synchronize` в проде)
- **Socket.IO** — сообщения и presence в реальном времени
- **React + Vite** — веб-клиент (`apps/web`), **Expo/React Native** — мобильный (`apps/mobile`), **Electron** — десктоп (`apps/desktop`)
- **class-validator** — валидация тел и query
- **@nestjs/throttler** — rate-limit чувствительных эндпоинтов
- **Firebase Cloud Messaging HTTP v1** — push (опционально, без ключей API работает)
- **HTTP-webhook для почты** — сброс пароля (опционально, без шлюза API работает)

## Структура

```text
apps/api
  src/
    modules/
      auth/      регистрация, логин, JWT, сброс пароля по email
      users/     поиск людей, телефон (только хэш), email, импорт контактов
      rooms/     общая комната, лички, группы, участники, удаление
      messages/  история, ответы, правка и удаление сообщений
      chat/      Socket.IO-шлюз и presence
      push/      push-токены и отправка в FCM
      health/    GET /health
    migrations/  SQL-схема, только через миграции
    common/      JWT-guard и декоратор текущего пользователя
    config/      валидация обязательных env
  scripts/       smoke, ws-test, explain, typeorm-cli
  test/          юнит-тесты auth, push-токенов, сброса пароля и QR-входа
apps/web         React + Vite: чаты, крипта, профиль, восстановление пароля
apps/mobile      Expo/React Native: те же экраны + push и импорт контактов
apps/desktop     Electron-обёртка веб-клиента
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

Веб-клиент поднимается отдельно (проксирует API через Vite):

```bash
pnpm dev:web   # http://localhost:5173
```

## Переменные окружения

| Переменная              | Обязательна | Назначение                                          |
| ----------------------- | ----------- | --------------------------------------------------- |
| `DATABASE_URL`          | да          | строка подключения PostgreSQL                       |
| `JWT_SECRET`            | да          | подпись JWT, от 16 символов (в проде — 32+)         |
| `JWT_EXPIRES_IN`        | нет         | срок жизни access-токена, по умолчанию `3650d` (≈10 лет, «не выбивает») |
| `PORT`                  | нет         | порт API, по умолчанию `3000`                       |
| `TRUST_PROXY`           | нет         | `true` за nginx, чтобы rate-limit видел реальный IP |
| `DB_SYNCHRONIZE`        | нет         | только локально `true`; в проде `false` + миграции  |
| `DB_LOGGING`            | нет         | `true` — логировать SQL                             |
| `FIREBASE_PROJECT_ID`   | нет         | push; без него отправка выключена                   |
| `FIREBASE_CLIENT_EMAIL` | нет         | service account                                     |
| `FIREBASE_PRIVATE_KEY`  | нет         | ключ можно писать одной строкой с `\n`              |
| `MAIL_HOST`             | нет         | SMTP-хост для реальной отправки писем                |
| `MAIL_PORT`             | нет         | SMTP-порт, по умолчанию `465`                        |
| `MAIL_SECURE`           | нет         | `true` на 465 (implicit TLS), `false` на 587; иначе выводится из порта |
| `MAIL_USER`             | нет         | логин SMTP                                           |
| `MAIL_PASS`             | нет         | пароль SMTP (для Gmail — «пароль приложения»)        |
| `MAIL_WEBHOOK_URL`      | нет         | HTTP-шлюз писем (если SMTP не задан)                 |
| `MAIL_WEBHOOK_TOKEN`    | нет         | Bearer-токен для шлюза, если он нужен               |
| `MAIL_FROM`             | нет         | адрес отправителя, по умолчанию `noreply@aurora.local` |
| `WEB_APP_URL`           | нет         | база ссылки `/reset-password?token=...` в письме    |
| `PASSWORD_RESET_TTL_MINUTES` | нет    | срок жизни токена, по умолчанию `30` (1–1440)       |
| `QR_LOGIN_TTL_SECONDS`  | нет         | срок жизни кода входа по QR, по умолчанию `120`      |

`ConfigModule` и CLI-миграции ищут `.env` сначала в корне репозитория, затем в
`apps/api/.env`. Валидатор не даст стартовать без `DATABASE_URL` и `JWT_SECRET`.

## Скрипты

| Команда                                                | Что делает                             |
| ------------------------------------------------------ | -------------------------------------- |
| `pnpm dev:api`                                         | API в watch-режиме                     |
| `pnpm dev:web`                                         | веб-клиент (Vite)                      |
| `pnpm dev:desktop`                                     | Electron-десктоп поверх собранного web |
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
| `POST`   | `/auth/register`                 | регистрация (username + обязательный email), `general`|
| `POST`   | `/auth/login`                    | логин по username или email, JWT и профиль            |
| `POST`   | `/auth/forgot-password`          | письмо со ссылкой; ответ всегда `204`                 |
| `POST`   | `/auth/reset-password`           | сменить пароль по токену из письма                    |
| `POST`   | `/auth/qr/create`                | браузер запрашивает код для QR-входа (без токена)     |
| `GET`    | `/auth/qr/status`                | опрос статуса: pending/expired/confirmed (+токен)     |
| `POST`   | `/auth/qr/approve`               | телефон (под JWT) подтверждает вход по коду           |
| `GET`    | `/health`                        | живость API, без токена и БД                          |
| `GET`    | `/users?q=`                      | поиск людей (от 2 символов), только `id` и `username` |
| `PATCH`  | `/users/me/phone`                | задать телефон, в БД только sha256                    |
| `PATCH`  | `/users/me/email`                | привязать/сменить email (для восстановления)          |
| `POST`   | `/users/contacts`                | импорт телефонной книги по хэшам, 10 запросов/мин     |
| `GET`    | `/contacts`                      | мои контакты (сохранённые за аккаунтом), `id`+`username`|
| `POST`   | `/contacts`                      | синхронизировать контакты по `userIds`, идемпотентно  |
| `GET`    | `/rooms`                         | список чатов с `peer`, `lastMessage`, `unreadCount`   |
| `POST`   | `/rooms/:id/read`                | отметить чат прочитанным (204)                        |
| `POST`   | `/rooms/direct`                  | личка по username, повторный вызов идемпотентен       |
| `POST`   | `/rooms/group`                   | создать группу `{name, memberUsernames[]}`, 201       |
| `PATCH`  | `/rooms/:id`                     | переименовать группу (только владелец)                |
| `GET`    | `/rooms/:id`                     | один чат                                              |
| `DELETE` | `/rooms/:id`                     | мягкое удаление (личку — любой участник, группу — владелец) |
| `GET`    | `/rooms/:id/members`             | участники                                             |
| `POST`   | `/rooms/:id/members`             | добавить в группу (только владелец)                   |
| `DELETE` | `/rooms/:id/members/:userId`     | выход или кик владельцем                              |
| `GET`    | `/rooms/:id/messages`            | история, `limit` и `before`                           |
| `GET`    | `/messages/search?q=&limit=`     | поиск по сообщениям пользователя в его чатах          |
| `PATCH`  | `/rooms/:id/messages/:messageId` | правка своего сообщения, ставит `editedAt`            |
| `DELETE` | `/rooms/:id/messages/:messageId` | удаление автором или владельцем                       |
| `POST`   | `/rooms/:id/messages/:messageId/reactions` | поставить реакцию (emoji)                  |
| `DELETE` | `/rooms/:id/messages/:messageId/reactions/:emoji` | убрать свою реакцию                 |
| `POST`   | `/rooms/:id/messages/:messageId/forward` | переслать сообщение в другой чат (`toRoomId`) |
| `POST`   | `/attachments`                   | загрузить вложение (base64), вернуть `Attachment`     |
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
| `message:updated` | сервер → комната | `Message` (после правки)          |
| `room:deleted`    | сервер → комната | `RoomDeletedPayload`              |
| `room:updated`    | сервер → клиент  | `RoomUpdatedPayload` (личная комната каждого затронутого) |
| `presence:update` | сервер → комната | `ChatPresencePayload`             |
| `typing:update`   | клиент ↔ сервер  | `TypingPayload` (`roomId`, `isTyping`) — релей в комнату |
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

## Восстановление пароля по email

Таблица `password_reset_tokens` (миграция `1796169600000-AddPasswordReset`):

| Колонка     | Тип                    | Смысл                                   |
| ----------- | ---------------------- | --------------------------------------- |
| `id`        | `uuid` PK              | идентификатор строки                    |
| `userId`    | `uuid` FK → `users.id` | владелец ссылки, `ON DELETE CASCADE`    |
| `tokenHash` | `char(64)` UNIQUE      | sha256 токена, самого токена в БД нет   |
| `expiresAt` | `timestamptz`          | когда ссылка перестаёт работать         |
| `usedAt`    | `timestamptz` NULL     | когда токен применили (одноразовость)   |
| `createdAt` | `timestamptz`          | когда запросили восстановление          |

У `users` добавлены `email` (необязательный), `emailLower` (UNIQUE, поиск без
учёта регистра) и `tokenVersion` (версия сессии для мгновенного отзыва JWT).

Сценарий:

1. Клиент вызывает `POST /auth/forgot-password { email }`. Ответ **всегда
   `204`**, есть аккаунт или нет: существование пользователя не угадывается.
2. Если email привязан, сервер гасит все предыдущие активные токены, создаёт
   новый (32 случайных байта), хранит только его sha256 и отправляет письмо.
3. Ссылка в письме ведёт на `${WEB_APP_URL}/reset-password?token=...`.
   Если `WEB_APP_URL` не задан, в письме будет сам токен — фронт может
   показать форму ввода кода.
4. Клиент вызывает `POST /auth/reset-password { token, password }`. Неверный,
   истёкший или уже использованный токен → `400`. Успех → `204`.
5. Пароль меняется, `tokenVersion` увеличивается: все ранее выданные
   access-токены сразу отклоняются, а открытые WebSocket-сессии принудительно
   закрываются. Нужен новый логин.

Правила безопасности:

- в БД только sha256 токена; утечка таблицы не даёт готовых ссылок;
- токен одноразовый, TTL по умолчанию 30 минут;
- новый запрос отменяет все старые ссылки пользователя;
- `forgot-password` и `reset-password` ограничены 10 запросами в минуту с IP;
- email можно привязать и старому аккаунту: `PATCH /users/me/email` под JWT,
  чужой адрес → `409`;
- без настроенного транспорта (SMTP или `MAIL_WEBHOOK_URL`) API стартует и
  отвечает как обычно, письмо не уходит, в лог пишется одна строка. CI и smoke
  почту не требуют.

Транспорт выбирается по приоритету:

1. **SMTP** — если заданы `MAIL_HOST`, `MAIL_USER`, `MAIL_PASS` (плюс
   необязательные `MAIL_PORT`, `MAIL_SECURE`). Подходит любой провайдер:
   Яндекс, Gmail (пароль приложения), Resend, SendGrid и т.п. Для реальной
   доставки `MAIL_FROM` должен быть существующим ящиком того же провайдера.
2. **HTTP-шлюз** — если задан `MAIL_WEBHOOK_URL`. Он получает `POST` с JSON:

```json
{
  "from": "noreply@aurora.local",
  "to": "user@example.com",
  "subject": "Aurora: восстановление пароля",
  "text": "...",
  "html": "..."
}
```

Если задан `MAIL_WEBHOOK_TOKEN`, добавляется заголовок
`Authorization: Bearer <token>`. Ошибка транспорта логируется, но не превращает
запрос восстановления в `500` и не раскрывает существование аккаунта.

## Вход по QR-коду (телефон → веб)

Таблица `qr_login_challenges` (миграция `1796256000000-AddQrLogin`) хранит
только sha256 от кода и секрета:

| Колонка      | Тип                    | Смысл                                        |
| ------------ | ---------------------- | -------------------------------------------- |
| `id`         | `uuid` PK              | идентификатор запроса                        |
| `codeHash`   | `char(64)` UNIQUE      | sha256 кода (код рисуется в QR)              |
| `secretHash` | `char(64)`             | sha256 секрета (остаётся у браузера)         |
| `userId`     | `uuid` FK → `users.id` | кто подтвердил вход, `ON DELETE CASCADE`     |
| `approvedAt` | `timestamptz` NULL     | когда телефон подтвердил                     |
| `usedAt`     | `timestamptz` NULL     | когда браузер забрал токен (одноразовость)   |
| `expiresAt`  | `timestamptz`          | когда код перестаёт работать                 |
| `createdAt`  | `timestamptz`          | когда создан запрос                          |

Сценарий:

1. Браузер (ещё без входа) вызывает `POST /auth/qr/create` → `201` с `code`,
   `secret` и `expiresAt`. В QR кладётся только `code` (`messenger://qr-login?code=...`);
   `secret` остаётся в памяти браузера.
2. Телефон, уже авторизованный, сканирует QR и вызывает
   `POST /auth/qr/approve { code }` под JWT → `204`. Повторное сканирование
   идемпотентно: владельцем остаётся тот, кто подтвердил первым.
3. Браузер опрашивает `GET /auth/qr/status?code=&secret=`. Ответ —
   `{ status: 'pending' }`, `{ status: 'expired' }` или
   `{ status: 'confirmed', accessToken, user }`. Токен выдаётся ровно один раз,
   после чего код становится `expired`.
4. Подтвердить вход может только авторизованный пользователь: `approve`
   защищён `JwtAuthGuard`.

Правила безопасности:

- в БД только sha256; сама картинка QR не даёт забрать токен без `secret`;
- код одноразовый, TTL по умолчанию 120 секунд (`QR_LOGIN_TTL_SECONDS`);
- просроченные записи вычищаются при создании нового запроса;
- чужой/подделанный `secret` неотличим от истёкшего кода (`expired`).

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

Клиенты (`apps/web`, `apps/mobile`) слушают `presence:update` в общем
`PresenceProvider` и показывают зелёный индикатор «в сети» на аватаре
собеседника в списке чатов и в шапке лички.

## Контакты аккаунта

Телефонная книга есть только у телефона, поэтому найденные по хэшам люди
сохраняются за аккаунтом (`user_contacts`, миграция
`1796256001000-AddUserContacts`) и видны на всех устройствах, включая веб:

| Метод  | Путь         | Назначение                                              |
| ------ | ------------ | ------------------------------------------------------- |
| `GET`  | `/contacts`  | список контактов, только `id` и `username`              |
| `POST` | `/contacts`  | `{ userIds }` — идемпотентно сохранить/домержить контакты|

Составной первичный ключ `(ownerId, contactId)` не даёт дублей; вставка идёт
через `ON CONFLICT DO NOTHING`. Себя и несуществующих пользователей сервер
молча пропускает; наружу отдаются только `id` и `username`.

## Непрочитанные сообщения

У каждого участника чата хранится точка отсчёта прочтения — `lastReadAt` в
`room_members` (миграция `1796256002000-AddRoomMemberLastRead`). `NULL`
означает «не читал ни разу»: тогда непрочитанным считается всё после
`joinedAt`.

- `GET /rooms` для каждого чата отдаёт `unreadCount` — число **чужих**
  (не моих) видимых сообщений после `COALESCE(lastReadAt, joinedAt)`.
  Считается одним SQL-запросом с группировкой по комнате.
- `POST /rooms/:id/read` (204) сдвигает `lastReadAt` на «сейчас»; доступен
  только участнику чата (иначе 403).

Клиенты (`apps/web`, `apps/mobile`) обнуляют счётчик при открытии чата и
показывают бейдж в списке чатов. Своё сообщение и сообщение в открытом чате
счётчик не увеличивают.

## Групповые чаты

Тип комнаты `group` (миграция `1796256003000-AddGroupRoomType`). Создатель
становится владельцем; у группы `peer = null`, а имя хранится в `Room.name`.

- `POST /rooms/group` — `{ name, memberUsernames[] }`, 201 и созданная
  `Room`. Несуществующие имена молча пропускаются, дубликаты и сам автор
  схлопываются; лимиты: имя 1–64 символа, до 100 участников (то есть до 99
  приглашённых за раз).
- `PATCH /rooms/:id` — `{ name }` переименовывает группу; только владелец.
- `POST /rooms/:id/members` — `{ username }` добавляет в группу; только
  владелец, 404 для несуществующего пользователя.
- `DELETE /rooms/:id/members/:userId` — владелец удаляет участника, любой
  участник выходит сам; владельца убрать нельзя.
- `DELETE /rooms/:id` — группу удаляет только владелец.

При любом изменении состава или имени сервер шлёт `room:updated`
(`RoomUpdatedPayload { roomId }`) в **личную** сокет-комнату каждого
затронутого пользователя. Клиент по этому событию перечитывает `GET /rooms`
и заходит в сокет-комнату чата, поэтому добавленный участник сразу видит
группу. Личку и общую комнату через эти ручки менять нельзя (403).

Веб и мобильный клиенты умеют создавать группу (диалог с названием и
списком участников) и управлять ею из карточки группы: участники с ролями,
переименование, добавление, кик и выход.

## Ответы и редактирование

- **Ответ.** `message:send` принимает `replyToId`. Сервер сохраняет снимок
  цитаты (`replyToId`, `replyToAuthorUsername`, `replyToText`), поэтому цитата
  переживает удаление и правку исходного сообщения. Превью обрезается до
  `Limits.replyPreviewMax` (160 символов), иначе ответ на «полотно» раздувал бы
  каждую выдачу истории. Клиент получает `Message.replyTo`
  (`{ id, authorUsername, text }`). Ответ на сообщение из другой комнаты
  отклоняется.
- **Правка.** `PATCH /rooms/:roomId/messages/:messageId` с `{ text }` меняет
  текст только своего сообщения (иначе 403), проставляет `editedAt` и рассылает
  `message:updated` (`Message`) в сокет-комнату чата. Тот же `trim` и лимит
  `1..messageMax`, что и при отправке.

Клиенты показывают ответ блоком-цитатой, а правку помечают «изменено». В
композере появляется строка контекста («Ответ @user» / «Изменение сообщения»)
с отменой (кнопка или Escape).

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
8. `pnpm --filter @messenger/api test` — тесты auth, push-токенов, сброса пароля и QR-входа;
9. `pnpm --filter @messenger/api migration:run` на чистой PostgreSQL 16;
10. запуск API, ожидание `/health` до 30 секунд и `smoke`;
11. при падении печатается лог API.

## Ветки и деплой

- `main` — стабильная ветка, только проверенный код.
- `feat/backend` — текущая работа по API; сюда идут коммиты.
- `feat/web-*`, `feat/mobile-*` — клиенты, используют `@messenger/shared`.

Инструкция по VPS, nginx, HTTPS, бэкапам и мониторингу — в
[`deploy/README.md`](deploy/README.md).
