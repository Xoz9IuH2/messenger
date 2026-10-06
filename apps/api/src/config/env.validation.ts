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

  if (errors.length > 0) {
    throw new Error(`Ошибка конфигурации:\n  - ${errors.join('\n  - ')}`);
  }

  return raw;
}
