/**
 * Проверка переменных окружения при старте.
 * Лучше упасть сразу с понятным текстом, чем потом ловить 500 в проде.
 */
export function validateEnv(raw: Record<string, unknown>): Record<string, unknown> {
  const errors: string[] = [];

  if (!raw.DATABASE_URL) {
    errors.push('DATABASE_URL обязателен (пример в .env.example)');
  }

  const jwtSecret = raw.JWT_SECRET;
  if (!jwtSecret) {
    errors.push('JWT_SECRET обязателен: без него токены не подписываются и все запросы падают');
  } else if (String(jwtSecret).length < 16) {
    errors.push('JWT_SECRET слишком короткий — нужно минимум 16 символов');
  }

  if (raw.NODE_ENV === 'production' && raw.DB_SYNCHRONIZE === 'true') {
    errors.push('DB_SYNCHRONIZE=true запрещено в production — там работают миграции');
  }

  // Почта необязательна: без MAIL_WEBHOOK_URL API работает, письма не уходят.
  // Но если адрес задан, он должен быть HTTP(S), иначе письмо молча не отправится.
  const mailWebhook = raw.MAIL_WEBHOOK_URL;
  if (mailWebhook && !/^https?:\/\//i.test(String(mailWebhook))) {
    errors.push('MAIL_WEBHOOK_URL должен начинаться с http:// или https://');
  }

  const webAppUrl = raw.WEB_APP_URL;
  if (webAppUrl && !/^https?:\/\//i.test(String(webAppUrl))) {
    errors.push('WEB_APP_URL должен начинаться с http:// или https://');
  }

  // TTL ссылки: положительное целое. Меньше минуты — бессмысленно,
  // больше суток — слишком долго живёт доступ к смене пароля.
  const ttl = raw.PASSWORD_RESET_TTL_MINUTES;
  if (ttl !== undefined && ttl !== '') {
    const parsed = Number(ttl);
    if (!Number.isInteger(parsed) || parsed < 1 || parsed > 1440) {
      errors.push('PASSWORD_RESET_TTL_MINUTES должен быть целым числом от 1 до 1440');
    }
  }

  if (errors.length > 0) {
    throw new Error(`Ошибка конфигурации:\n  - ${errors.join('\n  - ')}`);
  }

  return raw;
}
