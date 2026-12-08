# Деплой на VPS Артема

Сервер уже занят: `01-service.ru` и IP `185.65.200.135` смотрят в nginx на порты 80/443. Node на 3000 и 3001 — чужие сервисы. Их не трогаем.

## Что уже можно подготовить

1. Каталог `/home/mermaid/apps/messenger`
2. Deploy-ключ для приватного GitHub
3. `.env` с `PORT=3010`
4. systemd-юнит `messenger-api` (enable на VPS, слушает 127.0.0.1:3010)
5. nginx на порту **8080** (`messenger-8080`), не 80/443

## Что нужно от GitHub

В репозитории: Settings → Deploy keys → Add deploy key (read-only), ключ с сервера:

```
/home/mermaid/.ssh/messenger_deploy.pub
```

Потом:

```bash
cd /home/mermaid/apps
git clone --branch feat/web-desktop-crypto git@github.com:Xoz9IuH2/messenger.git messenger
cd messenger
pnpm install --frozen-lockfile
pnpm build
```

API поднимать только на `127.0.0.1:3010`. Наружу — когда будет свой поддомен, не поверх IP Артема.

`.env` лежит в корне репозитория (`/home/mermaid/apps/messenger/.env`). Для работы
rate-limit за nginx добавьте туда `TRUST_PROXY=true`: иначе API видит IP nginx
`127.0.0.1` и считает всех пользователей одним клиентом.

Для восстановления пароля по email добавьте в тот же `.env` один из вариантов.

SMTP (рекомендуется) — работает с любым провайдером (Яндекс, Gmail с «паролем
приложения», Resend, SendGrid):

```bash
MAIL_HOST=smtp.yandex.ru
MAIL_PORT=465
MAIL_SECURE=true
MAIL_USER=robot@your-domain.ru
MAIL_PASS=пароль-или-пароль-приложения
MAIL_FROM=robot@your-domain.ru
WEB_APP_URL=https://your-web-app.ru
PASSWORD_RESET_TTL_MINUTES=30
```

HTTP-шлюз (альтернатива, если рядом стоит отдельный SMTP-мост):

```bash
MAIL_WEBHOOK_URL=https://mail-gateway.example.com/send
# если шлюз требует токен:
MAIL_WEBHOOK_TOKEN=
MAIL_FROM=noreply@your-domain.ru
WEB_APP_URL=https://your-web-app.ru
PASSWORD_RESET_TTL_MINUTES=30
```

Почта необязательна: без SMTP и без `MAIL_WEBHOOK_URL` API работает, но письма
не уходят. Шлюз должен принимать `POST` с JSON `{ from, to, subject, text, html }`.
Для реальной доставки `MAIL_FROM` — существующий ящик того же домена/провайдера
(иначе письма уходят в спам или отклоняются). После добавления переменных
перезапустите `messenger-api`.

Демка: http://185.65.200.135:8080

API только на localhost:3010. После ребута API поднимает systemd, nginx поднимается сам.

## Бэкап БД (Postgres)

Раз в сутки копия базы сохраняется в `/home/mermaid/backups`, хранится только 7 последних копий.

```bash
sudo cp deploy/backup-db.sh /home/mermaid/apps/messenger/deploy/backup-db.sh
sudo chmod +x /home/mermaid/apps/messenger/deploy/backup-db.sh
sudo cp deploy/messenger-backup.service /etc/systemd/system/
sudo cp deploy/messenger-backup.timer /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now messenger-backup.timer
# Проверка вручную
sudo systemctl start messenger-backup.service
ls -lh /home/mermaid/backups/
```

Скрипт `backup-db.sh` использует `pg_dump`, берёт параметры подключения из `.env` (DB_HOST/DB_PORT/DB_NAME/DB_USER/DB_PASSWORD). Восстановление из бэкапа:

```bash
gunzip -c /home/mermaid/backups/messenger_YYYYMMDD_HHMMSS.sql.gz | psql -h ... -U ... -d messenger
```

## Мониторинг `/health`

Раз в минуту systemd-таймер дергает `GET /health`. После 3 провалов подряд
скрипт отправляет алерт в **Telegram Bot API** (бот + chat_id), после
восстановления — сообщение о том, что API снова отвечает. Алерт уходит один
раз на аварию, а не каждую минуту. Вместо Telegram можно задать generic
`ALERT_WEBHOOK_URL` — тогда уйдёт JSON `{"text":"..."}`.

В корневой `.env` добавить:

```bash
HEALTH_URL=http://127.0.0.1:3010/health
HEALTH_FAIL_THRESHOLD=3
TELEGRAM_BOT_TOKEN=123456:AA...
TELEGRAM_CHAT_ID=-100...
# или вместо Telegram:
# ALERT_WEBHOOK_URL=https://example.com/webhook
```

Установка:

```bash
sudo cp deploy/healthcheck.sh /home/mermaid/apps/messenger/deploy/healthcheck.sh
sudo chmod +x /home/mermaid/apps/messenger/deploy/healthcheck.sh
sudo cp deploy/messenger-healthcheck.service /etc/systemd/system/
sudo cp deploy/messenger-healthcheck.timer /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now messenger-healthcheck.timer
# Проверка вручную
sudo systemctl start messenger-healthcheck.service
systemctl list-timers messenger-healthcheck.timer
```

Состояние (сколько провалов подряд и отправлен ли уже алерт) лежит в
`/home/mermaid/.local/state/messenger-healthcheck/`.

## Не делать сейчас

- вешать сайт на этот же IP / 80 / 443
- автодеплой с `main` (там ещё каркас)
- открывать 3010 в фаерволе
