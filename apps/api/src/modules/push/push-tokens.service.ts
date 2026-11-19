import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { QueryFailedError, Repository } from 'typeorm';
import { PushToken, type PushPlatform } from './push-token.entity.js';

export interface RegisterPushTokenInput {
  token: string;
  platform: PushPlatform;
}

/** Наружу отдаём только метаданные: сам токен клиент и так знает. */
export interface PushTokenInfo {
  id: string;
  platform: PushPlatform;
  createdAt: string;
  updatedAt: string;
}

const TOKEN_MIN_LENGTH = 16;
const TOKEN_MAX_LENGTH = 4096;
/**
 * Токены FCM/APNs — это ASCII без пробелов. Разрешаем base64url и служебные
 * символы (`:`, `_`, `-`, `.`), но не пускаем переводы строк и пробелы:
 * иначе один «токен» может сломать заголовок при отправке.
 */
const TOKEN_PATTERN = /^[A-Za-z0-9._:/+=-]+$/;

/**
 * Push-токены устройства.
 *
 * Пять правил поведения (они же — контракт для мобильного клиента):
 *
 * 1. Один токен — один аккаунт. `token` уникален глобально; при регистрации
 *    с другим userId строка перепривязывается. Старый аккаунт перестаёт
 *    получать пуши на это устройство — это главное правило смены аккаунта.
 * 2. У одного пользователя может быть сколько угодно устройств: планшет,
 *    телефон, веб. Отправка идёт во все его токены.
 * 3. Повторная регистрация того же токена тем же пользователем идемпотентна:
 *    дубль не создаётся, обновляются platform и updatedAt (lastSeen).
 * 4. Снять токен может только его текущий владелец. `unregister` фильтрует
 *    по `token + userId`, поэтому чужой токен не отвязывается и не раскрывается
 *    (ответ всегда 204, даже если строки не было).
 * 5. Токены не зависят от Firebase на старте: без ключей API поднимается,
 *    а отправка (PushSenderService) деградирует в no-op. Смоук на проде
 *    не должен падать из-за отсутствия FCM-конфига.
 */
@Injectable()
export class PushTokensService {
  constructor(
    @InjectRepository(PushToken)
    private readonly tokens: Repository<PushToken>,
  ) {}

  async register(userId: string, input: RegisterPushTokenInput): Promise<PushTokenInfo> {
    const token = normalizePushToken(input.token);
    const existing = await this.tokens.findOneBy({ token });

    if (!existing) {
      try {
        const saved = await this.tokens.save(
          this.tokens.create({ userId, token, platform: input.platform }),
        );
        return toInfo(saved);
      } catch (error) {
        // Гонка: пока мы искали, тот же токен успел вставить другой запрос.
        // Unique-индекс не даёт дублю появиться — дочитываем строку и
        // обрабатываем её как обычную перепривязку.
        if (!isUniqueViolation(error)) {
          throw error;
        }
        const raced = await this.tokens.findOneBy({ token });
        if (!raced) {
          throw error;
        }
        return this.saveBinding(raced, userId, input.platform);
      }
    }

    return this.saveBinding(existing, userId, input.platform);
  }

  /**
   * Правила 1 и 3: одна строка на токен. Меняем владельца/платформу и
   * сохраняем — UpdateDateColumn сама обновит updatedAt.
   */
  private async saveBinding(
    existing: PushToken,
    userId: string,
    platform: PushPlatform,
  ): Promise<PushTokenInfo> {
    existing.userId = userId;
    existing.platform = platform;
    return toInfo(await this.tokens.save(existing));
  }

  /** Правило 4: удаляем только свою строку; отсутствие строки — не ошибка. */
  async unregister(userId: string, rawToken: string): Promise<void> {
    const token = normalizePushToken(rawToken);
    await this.tokens.delete({ token, userId });
  }

  async listForUser(userId: string): Promise<PushTokenInfo[]> {
    const rows = await this.tokens.findBy({ userId });
    return rows.sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime()).map(toInfo);
  }

  /** Для отправки: нужен сырой токен, наружу этот метод не выставляем. */
  async findRawForUser(userId: string): Promise<PushToken[]> {
    return this.tokens.findBy({ userId });
  }

  /** Токен умер на стороне FCM/APNs — убираем, чтобы не тратить запросы. */
  async removeById(id: string): Promise<void> {
    await this.tokens.delete({ id });
  }
}

export function normalizePushToken(raw: unknown): string {
  if (typeof raw !== 'string') {
    throw new BadRequestException('token обязателен');
  }
  const token = raw.trim();
  if (token.length < TOKEN_MIN_LENGTH || token.length > TOKEN_MAX_LENGTH) {
    throw new BadRequestException(
      `token должен быть длиной от ${TOKEN_MIN_LENGTH} до ${TOKEN_MAX_LENGTH} символов`,
    );
  }
  if (!TOKEN_PATTERN.test(token)) {
    throw new BadRequestException('token содержит недопустимые символы');
  }
  return token;
}

function toInfo(row: PushToken): PushTokenInfo {
  return {
    id: row.id,
    platform: row.platform,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function isUniqueViolation(error: unknown): boolean {
  return (
    error instanceof QueryFailedError && (error.driverError as { code?: string }).code === '23505'
  );
}
