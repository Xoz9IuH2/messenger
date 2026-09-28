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

Демка: http://185.65.200.135:8080  
API только на localhost:3010. После ребута API поднимает systemd, nginx поднимается сам.

## Не делать сейчас

- вешать сайт на этот же IP / 80 / 443
- автодеплой с `main` (там ещё каркас)
- открывать 3010 в фаерволе
