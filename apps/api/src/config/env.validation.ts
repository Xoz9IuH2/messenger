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

  // Почта необязательна: без настроек API работает, письма не уходят.
  // Но если настройки заданы — проверяем формат, чтобы ошибка была явной.
  const mailWebhook = raw.MAIL_WEBHOOK_URL;
  if (mailWebhook && !/^https?:\/\//i.test(String(mailWebhook))) {
    errors.push('MAIL_WEBHOOK_URL должен начинаться с http:// или https://');
  }

  const webAppUrl = raw.WEB_APP_URL;
  if (webAppUrl && !/^https?:\/\//i.test(String(webAppUrl))) {
    errors.push('WEB_APP_URL должен начинаться с http:// или https://');
  }

  const smtpHost = asTrimmedString(raw.MAIL_SMTP_HOST);
  const smtpUser = asTrimmedString(raw.MAIL_SMTP_USER);
  const smtpPass = asTrimmedString(raw.MAIL_SMTP_PASS);
  const smtpPort = asTrimmedString(raw.MAIL_SMTP_PORT);
  const smtpSecure = asTrimmedString(raw.MAIL_SMTP_SECURE);
  const smtpAny = [smtpHost, smtpUser, smtpPass, smtpPort, smtpSecure].some(Boolean);
  if (smtpAny) {
    if (!smtpHost) errors.push('MAIL_SMTP_HOST обязателен, если настроен SMTP');
    if (!smtpUser) errors.push('MAIL_SMTP_USER обязателен, если настроен SMTP');
    if (!smtpPass) errors.push('MAIL_SMTP_PASS обязателен, если настроен SMTP');
    if (smtpPort) {
      const parsed = Number(smtpPort);
      if (!Number.isInteger(parsed) || parsed < 1 || parsed > 65535) {
        errors.push('MAIL_SMTP_PORT должен быть целым числом от 1 до 65535');
      }
    }
    if (smtpSecure && !/^(true|false)$/i.test(smtpSecure)) {
      errors.push('MAIL_SMTP_SECURE должен быть true или false');
    }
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

function asTrimmedString(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}
