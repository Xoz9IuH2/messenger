#!/bin/bash
# Перезапускает туннель, если рукопожатие с WARP устарело.
# PersistentKeepalive = 25s в конфиге, поэтому при живой связи рукопожатие
# обновляется каждые ~2 минуты. Порог 300s = туннель точно мёртв.
set -u
IFACE=awg-alerts
export PATH=/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin

handshake=$(awg show "$IFACE" latest-handshakes 2>/dev/null | awk 'NR==1 {print $2}')
now=$(date +%s)

if [ -z "${handshake:-}" ] || [ "$handshake" = "0" ]; then
  logger -t awg-alerts-check "нет рукопожатия, перезапускаю туннель"
  systemctl restart awg-alerts.service
  exit 0
fi

age=$((now - handshake))
if [ "$age" -gt 300 ]; then
  logger -t awg-alerts-check "рукопожатие устарело (${age}s), перезапускаю туннель"
  systemctl restart awg-alerts.service
fi
