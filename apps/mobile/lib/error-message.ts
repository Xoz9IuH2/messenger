/** Текст ошибки из catch: без `any`, с запасным сообщением. */
export function errorMessage(e: unknown, fallback: string): string {
  if (e instanceof Error && e.message) return e.message;
  return fallback;
}
