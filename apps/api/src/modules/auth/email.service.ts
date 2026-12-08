import { Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import nodemailer from 'nodemailer';

export interface MailSendResult {
  sent: boolean;
  skipped: boolean;
  reason?: 'not-configured' | 'delivery-error';
}

interface SmtpConfig {
  kind: 'smtp';
  host: string;
  port: number;
  secure: boolean;
  user: string;
  pass: string;
  from: string;
  appUrl: string | null;
}

interface WebhookConfig {
  kind: 'webhook';
  webhookUrl: string;
  webhookToken: string | null;
  from: string;
  appUrl: string | null;
}

type MailConfig = SmtpConfig | WebhookConfig;

/**
 * Отправка писем для восстановления пароля.
 *
 * Поддерживает два транспорта (выбирается по env):
 * - SMTP (Gmail и любой другой SMTP-сервер) — приоритетный.
 * - HTTP webhook — запасной вариант для совместимости.
 *
 * Без настроенного транспорта API поднимается и работает, письмо не
 * отправляется, в лог пишется одна строка. Ошибка доставки не должна
 * превращать запрос восстановления в 500 — иначе существование аккаунта
 * начнёт угадываться по коду ответа.
 */
@Injectable()
export class EmailService implements OnModuleInit {
  private readonly logger = new Logger(EmailService.name);
  private readonly mail: MailConfig | null;
  private readonly transporter: nodemailer.Transporter | null;

  constructor(config: ConfigService) {
    this.mail = readMailConfig(config);
    this.transporter =
      this.mail?.kind === 'smtp'
        ? nodemailer.createTransport({
            host: this.mail.host,
            port: this.mail.port,
            secure: this.mail.secure,
            auth: { user: this.mail.user, pass: this.mail.pass },
          })
        : null;
  }

  onModuleInit(): void {
    if (!this.mail) {
      this.logger.log(
        'Почта не настроена (нет MAIL_SMTP_* и MAIL_WEBHOOK_URL): восстановление пароля работает, но письма не отправляются',
      );
      return;
    }
    if (this.mail.kind === 'smtp') {
      this.logger.log(`Почта включена: SMTP ${this.mail.host}:${this.mail.port} (${this.mail.user})`);
    } else {
      this.logger.log('Почта включена: письма уходят через HTTP-шлюз');
    }
  }

  get enabled(): boolean {
    return this.mail !== null;
  }

  /**
   * Письмо со ссылкой на сброс пароля. Возвращает результат, но никогда
   * не бросает исключение наружу: запрос восстановления должен отвечать
   * одинаково независимо от состояния почтового транспорта.
   */
  async sendPasswordReset(
    to: string,
    username: string,
    token: string,
    ttlMinutes: number,
  ): Promise<MailSendResult> {
    if (!this.mail) {
      return { sent: false, skipped: true, reason: 'not-configured' };
    }

    const link = this.mail.appUrl
      ? `${this.mail.appUrl.replace(/\/+$/, '')}/reset-password?token=${encodeURIComponent(token)}`
      : null;
    const lines = [
      `Здравствуйте, ${username}!`,
      '',
      'Мы получили запрос на восстановление пароля в Aurora.',
      '',
      'Если это были не вы — просто проигнорируйте это письмо. Пароль останется прежним.',
      'Если вы хотите восстановить пароль, перейдите по ссылке:',
      link ?? `Код для сброса (действует ${ttlMinutes} мин.): ${token}`,
      '',
      `Ссылка действует ${ttlMinutes} мин.`,
    ];
    const text = lines.join('\n');
    const action = link
      ? `<p style="margin:24px 0;"><a href="${escapeHtml(link)}" style="display:inline-block;padding:12px 20px;background:#4f7cff;color:#ffffff;text-decoration:none;border-radius:8px;font-weight:600;">Восстановить пароль</a></p>
         <p style="color:#666;font-size:13px;">Если кнопка не работает, скопируйте ссылку:<br><a href="${escapeHtml(link)}">${escapeHtml(link)}</a></p>`
      : `<p>Код для сброса (действует ${ttlMinutes} мин.): <b>${escapeHtml(token)}</b></p>`;
    const html = `
      <div style="font-family:Arial,sans-serif;max-width:560px;line-height:1.5;color:#1a1a1a;">
        <h2 style="margin:0 0 16px;">Восстановление пароля</h2>
        <p>Здравствуйте, ${escapeHtml(username)}!</p>
        <p>Мы получили запрос на восстановление пароля в Aurora.</p>
        <p><b>Если это были не вы</b> — просто проигнорируйте это письмо. Пароль останется прежним.</p>
        <p>Если вы хотите восстановить пароль, нажмите на кнопку ниже:</p>
        ${action}
        <p style="color:#666;font-size:13px;">Ссылка действует ${ttlMinutes} мин.</p>
      </div>`;

    const subject = 'Aurora — восстановление пароля';
    return this.send({ to, subject, text, html });
  }

  private async send(message: {
    to: string;
    subject: string;
    text: string;
    html: string;
  }): Promise<MailSendResult> {
    const mail = this.mail;
    if (!mail) {
      return { sent: false, skipped: true, reason: 'not-configured' };
    }

    try {
      if (mail.kind === 'smtp') {
        if (!this.transporter) {
          return { sent: false, skipped: true, reason: 'not-configured' };
        }
        await this.transporter.sendMail({
          from: mail.from,
          to: message.to,
          subject: message.subject,
          text: message.text,
          html: message.html,
        });
        return { sent: true, skipped: false };
      }

      const response = await fetch(mail.webhookUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(mail.webhookToken ? { Authorization: `Bearer ${mail.webhookToken}` } : {}),
        },
        body: JSON.stringify({ from: mail.from, ...message }),
        // Шлюз не должен подвешивать запрос восстановления: 10 секунд и хватит.
        signal: AbortSignal.timeout(10_000),
      });
      if (!response.ok) {
        // Тело ответа может содержать адрес — в лог его не пишем.
        this.logger.warn(`Письмо не отправлено: почтовый шлюз ответил ${response.status}`);
        return { sent: false, skipped: true, reason: 'delivery-error' };
      }
      return { sent: true, skipped: false };
    } catch (error) {
      this.logger.warn(`Письмо не отправлено: ${describeError(error)}`);
      return { sent: false, skipped: true, reason: 'delivery-error' };
    }
  }
}

function readMailConfig(config: ConfigService): MailConfig | null {
  const appUrl = config.get<string>('WEB_APP_URL')?.trim() || null;
  const fromEnv = config.get<string>('MAIL_FROM')?.trim();

  const smtpHost = config.get<string>('MAIL_SMTP_HOST')?.trim();
  const smtpUser = config.get<string>('MAIL_SMTP_USER')?.trim();
  const smtpPass = readSmtpPass(config);
  if (smtpHost && smtpUser && smtpPass) {
    const port = readPositiveInt(config.get<string>('MAIL_SMTP_PORT'), 465);
    const secureRaw = config.get<string>('MAIL_SMTP_SECURE')?.trim().toLowerCase();
    // По умолчанию: 465 => secure, иначе false (587/STARTTLS).
    const secure =
      secureRaw === 'true' ? true : secureRaw === 'false' ? false : port === 465;
    return {
      kind: 'smtp',
      host: smtpHost,
      port,
      secure,
      user: smtpUser,
      pass: smtpPass,
      from: fromEnv || smtpUser,
      appUrl,
    };
  }

  const webhookUrl = config.get<string>('MAIL_WEBHOOK_URL')?.trim();
  if (!webhookUrl) {
    return null;
  }
  return {
    kind: 'webhook',
    webhookUrl,
    webhookToken: config.get<string>('MAIL_WEBHOOK_TOKEN')?.trim() || null,
    from: fromEnv || 'noreply@aurora.local',
    appUrl,
  };
}

function readSmtpPass(config: ConfigService): string | null {
  const raw = config.get<string>('MAIL_SMTP_PASS');
  if (!raw) {
    return null;
  }
  // Gmail app password часто копируют с пробелами ("xxxx xxxx xxxx xxxx") — убираем их.
  const normalized = raw.replace(/\s+/g, '').trim();
  return normalized.length > 0 ? normalized : null;
}

function readPositiveInt(value: string | undefined, fallback: number): number {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

function describeError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
