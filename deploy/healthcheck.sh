#!/usr/bin/env bash
set -euo pipefail

# Проверка живости API раз в минуту (systemd timer).
# Алерт уходит в Telegram Bot API; если он не настроен — в generic webhook.
# После N провалов подряд отправляем одно сообщение, после восстановления — ещё одно.
#
# Настройки берутся из корневого .env:
#   HEALTH_URL=http://127.0.0.1:3010/health
#   HEALTH_FAIL_THRESHOLD=3
#   TELEGRAM_BOT_TOKEN=...
#   TELEGRAM_CHAT_ID=...
#   ALERT_WEBHOOK_URL=https://...   # альтернатива Telegram, JSON {"text":"..."}
#
# Ручной запуск:
#   /home/mermaid/apps/messenger/deploy/healthcheck.sh

ENV_FILE="${ENV_FILE:-/home/mermaid/apps/messenger/.env}"
if [ -f "$ENV_FILE" ]; then
  set -a
  # shellcheck disable=SC1090
  source "$ENV_FILE"
  set +a
fi

HEALTH_URL="${HEALTH_URL:-http://127.0.0.1:3010/health}"
FAIL_THRESHOLD="${HEALTH_FAIL_THRESHOLD:-3}"
STATE_DIR="${HEALTH_STATE_DIR:-/home/mermaid/.local/state/messenger-healthcheck}"
FAIL_FILE="$STATE_DIR/failures"
ALERTED_FILE="$STATE_DIR/alerted"
mkdir -p "$STATE_DIR"

json_escape() {
  printf '%s' "$1" | sed -e 's/\\/\\\\/g' -e 's/"/\\"/g' -e ':a' -e 'N' -e '$!ba' -e 's/\n/\\n/g'
}

send_alert() {
  local text="$1"

  if [ -n "${TELEGRAM_BOT_TOKEN:-}" ] && [ -n "${TELEGRAM_CHAT_ID:-}" ]; then
    if curl -fsS --max-time 10 \
      -X POST "https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/sendMessage" \
      --data-urlencode "chat_id=${TELEGRAM_CHAT_ID}" \
      --data-urlencode "text=${text}" >/dev/null; then
      return 0
    fi
    echo "healthcheck: не удалось отправить алерт в Telegram" >&2
    return 1
  fi

  if [ -n "${ALERT_WEBHOOK_URL:-}" ]; then
    if curl -fsS --max-time 10 \
      -X POST -H 'Content-Type: application/json' \
      --data "{\"text\":\"$(json_escape "$text")\"}" \
      "$ALERT_WEBHOOK_URL" >/dev/null; then
      return 0
    fi
    echo "healthcheck: не удалось отправить алерт в webhook" >&2
    return 1
  fi

  echo "healthcheck: ALERT: $text" >&2
  echo "healthcheck: задайте TELEGRAM_BOT_TOKEN/TELEGRAM_CHAT_ID или ALERT_WEBHOOK_URL" >&2
  return 1
}

timestamp="$(date -u +'%Y-%m-%dT%H:%M:%SZ')"
host="$(hostname)"

if curl -fsS --max-time 10 "$HEALTH_URL" >/dev/null 2>&1; then
  echo 0 >"$FAIL_FILE"

  if [ -f "$ALERTED_FILE" ]; then
    rm -f "$ALERTED_FILE"
    send_alert "✅ Messenger API снова отвечает

Хост: ${host}
URL: ${HEALTH_URL}
Время: ${timestamp}" || true
  fi
else
  failures="$(cat "$FAIL_FILE" 2>/dev/null || echo 0)"
  failures=$((failures + 1))
  echo "$failures" >"$FAIL_FILE"

  echo "healthcheck: $HEALTH_URL недоступен ($failures подряд)" >&2

  if [ "$failures" -ge "$FAIL_THRESHOLD" ] && [ ! -f "$ALERTED_FILE" ]; then
    if send_alert "🚨 Messenger API недоступен

Хост: ${host}
URL: ${HEALTH_URL}
Провалов подряд: ${failures}
Порог: ${FAIL_THRESHOLD}
Время: ${timestamp}"; then
      touch "$ALERTED_FILE"
    fi
  fi
fi

# Для systemd это нормальное завершение: состояние храним в файле, а не в exit code.
exit 0
