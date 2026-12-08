/**
 * Внутренние события шины Nest EventEmitter.
 *
 * Держим имена и типы в одном месте, чтобы продюсер (PasswordResetService)
 * и потребитель (ChatGateway) не расходились в строковых литералах.
 */

/**
 * Пароль изменён: все ранее выданные токены пользователя отозваны.
 * HTTP-guard проверяет tokenVersion сам, а открытые WebSocket-соединения
 * нужно принудительно закрыть — иначе украденная сессия продолжит получать
 * сообщения до перезапуска сокета.
 */
export const SESSIONS_REVOKED_EVENT = 'user.sessions.revoked';

export interface SessionsRevokedEvent {
  userId: string;
}
