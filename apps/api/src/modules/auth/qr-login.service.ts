import { randomBytes } from 'node:crypto';
import { BadRequestException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import {
  Limits,
  QrLoginStatus,
  type QrLoginStartResponse,
  type QrLoginStatusResponse,
} from '@messenger/shared';
import { IsNull, LessThanOrEqual, Repository } from 'typeorm';
import { UsersService } from '../users/users.service.js';
import { AuthService } from './auth.service.js';
import { hashToken } from './password-reset.service.js';
import { QrLoginChallenge } from './qr-login-challenge.entity.js';

const INVALID_QR_MESSAGE = 'QR-код недействителен или истёк';

/**
 * Вход по QR-коду (связка «телефон → веб»).
 *
 * Правила:
 * - в базе только sha256 от `code` и `secret`, сами значения наружу не утекают;
 * - `secret` не попадает в QR: украденный скриншот QR не даёт забрать токен;
 * - код одноразовый и живёт считаные минуты;
 * - подтвердить вход может только авторизованный телефон (JWT).
 */
@Injectable()
export class QrLoginService {
  private readonly ttlSeconds: number;

  constructor(
    @InjectRepository(QrLoginChallenge)
    private readonly challenges: Repository<QrLoginChallenge>,
    private readonly users: UsersService,
    private readonly auth: AuthService,
    config: ConfigService,
  ) {
    this.ttlSeconds = readPositiveInt(
      config.get<string>('QR_LOGIN_TTL_SECONDS'),
      Limits.qrLoginTtlSeconds,
    );
  }

  /** Браузер создаёт запрос: возвращаем код для QR и секрет — он остаётся у браузера. */
  async create(): Promise<QrLoginStartResponse> {
    await this.cleanupExpired();

    const code = randomBytes(24).toString('base64url');
    const secret = randomBytes(32).toString('base64url');
    const expiresAt = new Date(Date.now() + this.ttlSeconds * 1000);

    await this.challenges.save(
      this.challenges.create({
        codeHash: hashToken(code),
        secretHash: hashToken(secret),
        userId: null,
        approvedAt: null,
        usedAt: null,
        expiresAt,
      }),
    );

    return { code, secret, expiresAt: expiresAt.toISOString() };
  }

  /** Телефон подтверждает вход. Идемпотентно: повторное сканирование не падает. */
  async approve(code: string, userId: string): Promise<void> {
    const row = await this.challenges.findOneBy({ codeHash: hashToken(code) });
    if (!row || row.usedAt || isExpired(row.expiresAt)) {
      throw new BadRequestException(INVALID_QR_MESSAGE);
    }
    if (row.approvedAt) {
      return;
    }

    // Атомарно: подтвердить может только первый запрос.
    await this.challenges.update(
      { id: row.id, approvedAt: IsNull() },
      { userId, approvedAt: new Date() },
    );
  }

  /** Браузер опрашивает статус и при подтверждении получает токен (один раз). */
  async status(code: string, secret: string): Promise<QrLoginStatusResponse> {
    const row = await this.challenges.findOneBy({ codeHash: hashToken(code) });
    // Чужой/просроченный/подделанный secret не отличаем от «истёк».
    if (!row || row.secretHash !== hashToken(secret)) {
      return { status: QrLoginStatus.Expired };
    }
    if (row.usedAt || isExpired(row.expiresAt)) {
      return { status: QrLoginStatus.Expired };
    }
    if (!row.approvedAt || !row.userId) {
      return { status: QrLoginStatus.Pending };
    }

    // Забираем токен ровно один раз.
    const claimed = await this.challenges.update(
      { id: row.id, usedAt: IsNull() },
      { usedAt: new Date() },
    );
    if (claimed.affected !== 1) {
      return { status: QrLoginStatus.Expired };
    }

    const user = await this.users.findById(row.userId);
    if (!user) {
      throw new BadRequestException(INVALID_QR_MESSAGE);
    }

    const session = await this.auth.issueSession(user);
    return { status: QrLoginStatus.Confirmed, ...session };
  }

  /** Убираем старые записи, чтобы таблица не росла бесконечно. */
  private async cleanupExpired(): Promise<void> {
    await this.challenges.delete({ expiresAt: LessThanOrEqual(new Date()) });
  }
}

function isExpired(expiresAt: Date): boolean {
  return expiresAt.getTime() <= Date.now();
}

function readPositiveInt(value: string | undefined, fallback: number): number {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}
