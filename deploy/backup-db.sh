#!/usr/bin/env bash
set -euo pipefail

BACKUP_DIR="/home/mermaid/backups"
mkdir -p "$BACKUP_DIR"

# Загружаем переменные окружения, если есть
ENV_FILE="/home/mermaid/apps/messenger/.env"
if [ -f "$ENV_FILE" ]; then
  set -a
  # shellcheck disable=SC1090
  source "$ENV_FILE"
  set +a
fi

# Параметры подключения по умолчанию (при необходимости переопределить в .env)
DB_HOST="${DB_HOST:-127.0.0.1}"
DB_PORT="${DB_PORT:-5432}"
DB_NAME="${DB_NAME:-messenger}"
DB_USER="${DB_USER:-mermaid}"
DB_PASSWORD="${DB_PASSWORD:-}"

export PGPASSWORD="$DB_PASSWORD"

TIMESTAMP="$(date +%Y%m%d_%H%M%S)"
BACKUP_FILE="$BACKUP_DIR/messenger_${TIMESTAMP}.sql.gz"

pg_dump -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USER" -d "$DB_NAME" --no-owner --no-privileges | gzip > "$BACKUP_FILE"

# Храним только последние 7 бэкапов
ls -1t "$BACKUP_DIR"/messenger_*.sql.gz 2>/dev/null | tail -n +8 | xargs -r rm -f

echo "Backup created: $BACKUP_FILE"
