import { createSign } from 'node:crypto';
import { Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PushTokensService } from './push-tokens.service.js';

export interface PushNotification {
  title: string;
  body: string;
  /** Только строки: FCM HTTP v1 не принимает числа и вложенные объекты в data. */
  data?: Record<string, string>;
}

export interface PushSendResult {
  sent: number;
  failed: number;
  skipped: boolean;
  reason?: 'not-configured' | 'no-tokens' | 'delivery-error';
}

interface FirebaseConfig {
  projectId: string;
  clientEmail: string;
  privateKey: string;
}

const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const FCM_SCOPE = 'https://www.googleapis.com/auth/firebase.messaging';
const JWT_GRANT = 'urn:ietf:params:oauth:grant-type:jwt-bearer';

class FcmError extends Error {
  constructor(
    readonly status: number,
    readonly body: string,
  ) {
    super(`FCM ${status}: ${body}`);
  }
}

/**
 * Отправка push через Firebase Cloud Messaging HTTP v1.
 *
 * Правило 5 из PushTokensService: без ключей Firebase сервис не падает и не
 * мешает старту API. Он просто выключается и пишет в лог одну строку.
 * Отправка никогда не бросает наружу — бизнес-операция (например, новое
 * сообщение) не должна откатываться из-за недоступного FCM.
 */
@Injectable()
export class PushSenderService implements OnModuleInit {
  private readonly logger = new Logger(PushSenderService.name);
  private readonly firebase: FirebaseConfig | null;

  constructor(
    config: ConfigService,
    private readonly tokens: PushTokensService,
  ) {
    this.firebase = readFirebaseConfig(config);
  }

  onModuleInit(): void {
    if (this.firebase) {
      this.logger.log(`Push включён: Firebase project ${this.firebase.projectId}`);
    } else {
      this.logger.log(
        'Firebase-ключи не заданы: push отключён, API и смоук работают в обычном режиме',
      );
    }
  }

  get enabled(): boolean {
    return this.firebase !== null;
  }

  async sendToUser(userId: string, notification: PushNotification): Promise<PushSendResult> {
    if (!this.firebase) {
      return { sent: 0, failed: 0, skipped: true, reason: 'not-configured' };
    }

    const rows = await this.tokens.findRawForUser(userId);
    if (rows.length === 0) {
      return { sent: 0, failed: 0, skipped: true, reason: 'no-tokens' };
    }

    let accessToken: string;
    try {
      accessToken = await this.getAccessToken(this.firebase);
    } catch (error) {
      this.logger.warn(`Push пропущен: не удалось получить токен Google (${describeError(error)})`);
      return { sent: 0, failed: 0, skipped: true, reason: 'delivery-error' };
    }

    let sent = 0;
    let failed = 0;
    for (const row of rows) {
      try {
        await this.sendToToken(this.firebase, accessToken, row.token, notification);
        sent += 1;
      } catch (error) {
        failed += 1;
        this.logger.warn(`Push на устройство ${row.id} не ушёл: ${describeError(error)}`);
        // 404/UNREGISTERED — токен отозван (приложение удалено, устройство
        // сменило владельца). Хранить его дальше бессмысленно.
        if (error instanceof FcmError && error.status === 404) {
          await this.tokens.removeById(row.id);
        }
      }
    }

    if (sent === 0 && failed > 0) {
      return { sent, failed, skipped: true, reason: 'delivery-error' };
    }
    return { sent, failed, skipped: sent === 0 };
  }

  private async getAccessToken(firebase: FirebaseConfig): Promise<string> {
    const assertion = signServiceAccountJwt(firebase);
    const response = await fetch(TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: JWT_GRANT,
        assertion,
      }).toString(),
    });
    const text = await response.text();
    if (!response.ok) {
      throw new Error(`OAuth ${response.status}: ${text}`);
    }
    const parsed = JSON.parse(text) as { access_token?: string };
    if (!parsed.access_token) {
      throw new Error('OAuth не вернул access_token');
    }
    return parsed.access_token;
  }

  private async sendToToken(
    firebase: FirebaseConfig,
    accessToken: string,
    token: string,
    notification: PushNotification,
  ): Promise<void> {
    const response = await fetch(
      `https://fcm.googleapis.com/v1/projects/${encodeURIComponent(firebase.projectId)}/messages:send`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          message: {
            token,
            notification: { title: notification.title, body: notification.body },
            ...(notification.data ? { data: notification.data } : {}),
          },
        }),
      },
    );
    if (!response.ok) {
      throw new FcmError(response.status, await response.text());
    }
  }
}

/** Все три переменные обязательны; иначе push выключен, а не «наполовину». */
function readFirebaseConfig(config: ConfigService): FirebaseConfig | null {
  const projectId = config.get<string>('FIREBASE_PROJECT_ID')?.trim();
  const clientEmail = config.get<string>('FIREBASE_CLIENT_EMAIL')?.trim();
  const rawPrivateKey = config.get<string>('FIREBASE_PRIVATE_KEY')?.trim();
  if (!projectId || !clientEmail || !rawPrivateKey) {
    return null;
  }
  return {
    projectId,
    clientEmail,
    // В .env ключ часто лежит одной строкой с \n — возвращаем реальные переносы.
    privateKey: unquote(rawPrivateKey).replace(/\\n/g, '\n'),
  };
}

function unquote(value: string): string {
  if (
    (value.startsWith('"') && value.endsWith('"')) ||
    (value.startsWith("'") && value.endsWith("'"))
  ) {
    return value.slice(1, -1);
  }
  return value;
}

function signServiceAccountJwt(firebase: FirebaseConfig): string {
  const now = Math.floor(Date.now() / 1000);
  const header = base64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const payload = base64url(
    JSON.stringify({
      iss: firebase.clientEmail,
      scope: FCM_SCOPE,
      aud: TOKEN_URL,
      iat: now,
      exp: now + 3600,
    }),
  );
  const signer = createSign('RSA-SHA256');
  signer.update(`${header}.${payload}`);
  signer.end();
  return `${header}.${payload}.${base64url(signer.sign(firebase.privateKey))}`;
}

function base64url(input: string | Buffer): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

function describeError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
