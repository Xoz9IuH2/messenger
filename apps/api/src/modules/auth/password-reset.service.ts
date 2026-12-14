import { createHash, randomBytes } from 'node:crypto';
import { BadRequestException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { InjectRepository } from '@nestjs/typeorm';
import * as bcrypt from 'bcryptjs';
import { IsNull, Repository } from 'typeorm';
import { SESSIONS_REVOKED_EVENT, type SessionsRevokedEvent } from '../../common/events.js';
import { UsersService } from '../users/users.service.js';
import { EmailService } from './email.service.js';
import { PasswordResetToken } from './password-reset-token.entity.js';

const DEFAULT_TTL_MINUTES = 30;
const INVALID_TOKEN_MESSAGE = 'Ссылка для восстановления недействительна или истекла';

/**
 * Восстановление пароля по email.
 *
 * Ключевые правила:
 * - на запрос восстановления отвечаем одинаково, есть аккаунт или нет;
 * - в базе хранится только sha256 токена, сам токен — лишь в письме;
 * - токен одноразовый и живёт ограниченное время;
 * - новый запрос гасит все предыдущие неиспользованные токены;
 * - успешный сброс меняет пароль и увеличивает tokenVersion, поэтому
 *   все старые access-токены сразу становятся недействительными.
 */
@Injectable()
export class PasswordResetService {
  private readonly ttlMinutes: number;

  constructor(
    @InjectRepository(PasswordResetToken)
    private readonly tokens: Repository<PasswordResetToken>,
    private readonly users: UsersService,
    private readonly email: EmailService,
    private readonly events: EventEmitter2,
    config: ConfigService,
  ) {
    this.ttlMinutes = readPositiveInt(
      config.get<string>('PASSWORD_RESET_TTL_MINUTES'),
      DEFAULT_TTL_MINUTES,
    );
  }

  async request(email: string): Promise<void> {
    const user = await this.users.findByEmail(email);
    // Не палим существование аккаунта: наружу всегда одинаковый 204.
    if (!user?.email) {
      return;
    }

    await this.invalidateActiveTokens(user.id);

    const token = randomBytes(32).toString('base64url');
    const row = this.tokens.create({
      userId: user.id,
      tokenHash: hashToken(token),
      expiresAt: new Date(Date.now() + this.ttlMinutes * 60_000),
      usedAt: null,
    });
    await this.tokens.save(row);

    // Ошибка почтового шлюза уже поймана внутри EmailService: запрос
    // восстановления не должен зависеть от доступности почты.
    await this.email.sendPasswordReset(user.email, user.username, token, this.ttlMinutes);
  }

  async reset(token: string, password: string): Promise<void> {
    const row = await this.tokens.findOneBy({ tokenHash: hashToken(token) });
    if (!row || row.usedAt || row.expiresAt.getTime() <= Date.now()) {
      throw new BadRequestException(INVALID_TOKEN_MESSAGE);
    }

    const user = await this.users.findById(row.userId);
    if (!user) {
      throw new BadRequestException(INVALID_TOKEN_MESSAGE);
    }

    // Атомарно «забираем» токен: UPDATE ... WHERE usedAt IS NULL.
    // Два параллельных запроса с одной ссылкой не должны оба сменить пароль —
    // второй увидит affected = 0 и получит тот же 400.
    const claimed = await this.tokens.update(
      { id: row.id, usedAt: IsNull() },
      { usedAt: new Date() },
    );
    if (claimed.affected !== 1) {
      throw new BadRequestException(INVALID_TOKEN_MESSAGE);
    }

    const passwordHash = await bcrypt.hash(password, 10);
    await this.users.changePassword(user.id, passwordHash);

    // Остальные активные токены пользователя тоже гасим: после сброса
    // пароля старые ссылки не должны оставаться рабочими.
    await this.invalidateActiveTokens(user.id);

    // И рвём уже открытые сокеты: handshake проверяет версию только при
    // подключении, поэтому без этого украденная сессия дожила бы до
    // переподключения и продолжала получать сообщения.
    this.events.emit(SESSIONS_REVOKED_EVENT, { userId: user.id } satisfies SessionsRevokedEvent);
  }

  /**
   * Запрос на смену пароля из настроек.
   *
   * Пользователь уже авторизован, но подтверждение всё равно идёт на email:
   * токен помечен kind='change' и не подходит для сброса пароля.
   */
  async requestChange(userId: string): Promise<void> {
    const user = await this.users.findById(userId);
    if (!user) {
      throw new BadRequestException('Пользователь не найден');
    }
    if (!user.email) {
      throw new BadRequestException(
        'Сначала привяжите email — на него придёт подтверждение',
      );
    }

    await this.invalidateActiveTokens(user.id);

    const token = randomBytes(32).toString('base64url');
    await this.tokens.save(
      this.tokens.create({
        userId: user.id,
        tokenHash: hashToken(token),
        expiresAt: new Date(Date.now() + this.ttlMinutes * 60_000),
        usedAt: null,
        kind: 'change',
      }),
    );

    await this.email.sendPasswordChange(
      user.email,
      user.username,
      token,
      this.ttlMinutes,
    );
  }

  /** Подтверждение смены пароля по токену из письма. */
  async change(token: string, password: string): Promise<void> {
    const row = await this.tokens.findOneBy({
      tokenHash: hashToken(token),
      kind: 'change',
    });
    if (!row || row.usedAt || row.expiresAt.getTime() <= Date.now()) {
      throw new BadRequestException(INVALID_TOKEN_MESSAGE);
    }

    const user = await this.users.findById(row.userId);
    if (!user) {
      throw new BadRequestException(INVALID_TOKEN_MESSAGE);
    }

    const claimed = await this.tokens.update(
      { id: row.id, usedAt: IsNull() },
      { usedAt: new Date() },
    );
    if (claimed.affected !== 1) {
      throw new BadRequestException(INVALID_TOKEN_MESSAGE);
    }

    const passwordHash = await bcrypt.hash(password, 10);
    await this.users.changePassword(user.id, passwordHash);
    await this.invalidateActiveTokens(user.id);

    this.events.emit(
      SESSIONS_REVOKED_EVENT,
      { userId: user.id } satisfies SessionsRevokedEvent,
    );
  }

  /** Помечает все неиспользованные токены пользователя как применённые. */
  private async invalidateActiveTokens(userId: string): Promise<void> {
    await this.tokens.update({ userId, usedAt: IsNull() }, { usedAt: new Date() });
  }
}

/** В базе только хэш: утечка таблицы не даёт готовых ссылок. */
export function hashToken(token: string): string {
  return createHash('sha256').update(token, 'utf8').digest('hex');
}

function readPositiveInt(value: string | undefined, fallback: number): number {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}
