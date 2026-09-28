# Messenger

Monorepo мессенджера: NestJS API, React web-клиент и Electron desktop-обёртка.

## Требования

- Node.js 20+
- pnpm 12+

## Запуск

В первом терминале запусти API:

```bash
pnpm install
pnpm build
pnpm dev:api
```

Во втором терминале запусти веб:

```bash
pnpm dev:web
```

Открой `http://localhost:5173`. Сначала регистрация или вход, затем список чатов, личка по username и страница `/crypto`.

Пользователи, комнаты и история сейчас в памяти API: после перезапуска сервера всё сбрасывается. HTTP-контракт уже как у бэка с Postgres: `POST /auth/*`, `GET /rooms`, `POST /rooms/direct`, `GET /rooms/:id/messages`, сокет с JWT.

Для desktop сначала собери web. Electron должен быть установлен локально:

```bash
pnpm --filter @messenger/desktop exec node node_modules/electron/install.js
```

Затем:

```bash
pnpm dev:desktop
```

Desktop открывает собранный `apps/web/dist` напрямую, поэтому API должен быть запущен отдельно. В dev можно передать `MESSENGER_WEB_URL=http://localhost:5173`. Упаковку установщика и подпись приложений добавим позже.

## Проверки

```bash
pnpm build
pnpm lint
pnpm test:smoke
```

`test:smoke` поднимает API на порту `3107` и проверяет регистрацию, список комнат, историю, 403 на чужую личку, отказ сокета без токена и endpoint криптовалют.

## Структура

- `apps/api` — NestJS API, auth, комнаты, история, WebSocket чат и `GET /crypto/markets`
- `apps/web` — React/Vite клиент
- `apps/desktop` — Electron-обёртка
- `packages/shared` — общие TypeScript-типы и события

Не коммитьте `.env` и секреты. Vite читает `apps/web/.env`. API пока принимает `PORT`, `JWT_SECRET` и необязательный `COINGECKO_API_KEY` из окружения процесса, корневой `.env` автоматически не загружается.

Это локальный прототип: данные в памяти, без Postgres. Не публикуйте API в интернете. Кеш курсов хранится в памяти 60 секунд; при сбое провайдера возвращается последний кеш с исходным `updatedAt`.
