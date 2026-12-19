import { Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import nodemailer, { type Transporter } from 'nodemailer';

export interface MailSendResult {
  sent: boolean;
  skipped: boolean;
  reason?: 'not-configured' | 'delivery-error';
}

interface MailMessage {
  from: string;
  to: string;
  subject: string;
  text: string;
  html: string;
}

interface SmtpConfig {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  pass: string;
}

interface WebhookConfig {
  url: string;
  token: string | null;
}

type Transport =
  | { kind: 'smtp'; smtp: SmtpConfig; transporter: Transporter }
  | { kind: 'webhook'; webhook: WebhookConfig };

/**
 * Отправка писем.
 *
 * Транспорт выбирается по приоритету:
 *   1. SMTP (nodemailer) — если заданы MAIL_HOST, MAIL_USER и MAIL_PASS;
 *   2. HTTP-шлюз — если задан MAIL_WEBHOOK_URL:
 *      POST JSON `{ from, to, subject, text, html }`;
 *   3. иначе почта выключена.
 *
 * Почему два варианта: SMTP — универсальный путь для реальной доставки
 * (Яндекс/Gmail/Resend/SendGrid — все умеют SMTP), а HTTP-шлюз оставлен для
 * деплоя, где рядом живёт отдельный SMTP-мост. Правило то же, что у push:
 * без настроенного транспорта API поднимается и работает, письмо не уходит,
 * в лог пишется одна строка. Ошибка доставки не должна превращать запрос
 * восстановления в 500 — иначе существование аккаунта начнёт угадываться
 * по коду ответа.
 */
@Injectable()
export class EmailService implements OnModuleInit {
  private readonly logger = new Logger(EmailService.name);
  private readonly transport: Transport | null;
  private readonly from: string;
  private readonly appUrl: string | null;

  constructor(config: ConfigService) {
    this.from = config.get<string>('MAIL_FROM')?.trim() || 'noreply@aurora.local';
    this.appUrl = config.get<string>('WEB_APP_URL')?.trim() || null;

    const smtp = readSmtpConfig(config);
    if (smtp) {
      this.transport = {
        kind: 'smtp',
        smtp,
        transporter: nodemailer.createTransport({
          host: smtp.host,
          port: smtp.port,
          secure: smtp.secure,
          auth: { user: smtp.user, pass: smtp.pass },
        }),
      };
    } else {
      const webhook = readWebhookConfig(config);
      this.transport = webhook ? { kind: 'webhook', webhook } : null;
    }
  }

  onModuleInit(): void {
    if (!this.transport) {
      this.logger.log(
        'Почта не настроена (нет SMTP и нет MAIL_WEBHOOK_URL): восстановление пароля работает, но письма не отправляются',
      );
    } else if (this.transport.kind === 'smtp') {
      this.logger.log(
        `Почта включена: письма уходят через SMTP ${this.transport.smtp.host}:${this.transport.smtp.port}`,
      );
    } else {
      this.logger.log('Почта включена: письма уходят через HTTP-шлюз');
    }
  }

  get enabled(): boolean {
    return this.transport !== null;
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
    if (!this.transport) {
      return { sent: false, skipped: true, reason: 'not-configured' };
    }

    const link = this.appUrl
      ? `${this.appUrl.replace(/\/+$/, '')}/reset-password?token=${encodeURIComponent(token)}`
      : null;
    const lines = [
      `Здравствуйте, ${username}!`,
      '',
      'Вы запросили восстановление пароля в мессенджере Aurora.',
      link
        ? `Перейдите по ссылке (действует ${ttlMinutes} мин.): ${link}`
        : `Введите этот код в приложении (действует ${ttlMinutes} мин.): ${token}`,
      '',
      'Если вы не запрашивали восстановление, просто проигнорируйте письмо.',
      'Пароль останется прежним.',
    ];
    const text = lines.join('\n');
    const html = [
      `<p>Здравствуйте, ${username}!</p>`,
      '<p>Вы запросили восстановление пароля в мессенджере Aurora.</p>',
      link
        ? `<p><a href="${link}">Сбросить пароль</a> (ссылка действует ${ttlMinutes} мин.)</p>`
        : `<p>Код для сброса (действует ${ttlMinutes} мин.): <b>${token}</b></p>`,
      '<p>Если вы не запрашивали восстановление, просто проигнорируйте письмо. Пароль останется прежним.</p>',
    ].join('');

    return this.send({
      from: this.from,
      to,
      subject: 'Aurora: восстановление пароля',
      text,
      html,
    });
  }

  /**
   * Письмо для смены пароля из настроек.
   *
   * Отличается от сброса только формулировкой: пользователь не потерял пароль,
   * а сам попросил сменить. Ссылка ведёт на ту же страницу с токеном.
   */
  async sendPasswordChange(
    to: string,
    username: string,
    token: string,
    ttlMinutes: number,
  ): Promise<MailSendResult> {
    if (!this.transport) {
      return { sent: false, skipped: true, reason: 'not-configured' };
    }

    const link = this.appUrl
      ? `${this.appUrl.replace(/\/+$/, '')}/reset-password?token=${encodeURIComponent(token)}`
      : null;
    const lines = [
      `Здравствуйте, ${username}!`,
      '',
      'Вы запросили смену пароля в мессенджере Aurora.',
      link
        ? `Подтвердите смену по ссылке (действует ${ttlMinutes} мин.): ${link}`
        : `Введите этот код в приложении (действует ${ttlMinutes} мин.): ${token}`,
      '',
      'Если вы не запрашивали смену пароля, просто проигнорируйте письмо.',
      'Пароль останется прежним.',
    ];
    const html = [
      `<p>Здравствуйте, ${username}!</p>`,
      '<p>Вы запросили смену пароля в мессенджере Aurora.</p>',
      link
        ? `<p><a href="${link}">Подтвердить смену</a> (действует ${ttlMinutes} мин.)</p>`
        : `<p>Введите код (действует ${ttlMinutes} мин.): <b>${token}</b></p>`,
      '<p>Если вы не запрашивали смену пароля, просто проигнорируйте письмо. Пароль останется прежним.</p>',
    ].join('');

    return this.send({
      from: this.from,
      to,
      subject: 'Aurora: подтверждение смены пароля',
      text: lines.join('\n'),
      html,
    });
  }

  private async send(message: MailMessage): Promise<MailSendResult> {
    const transport = this.transport;
    if (!transport) {
      return { sent: false, skipped: true, reason: 'not-configured' };
    }

    try {
      if (transport.kind === 'smtp') {
        await transport.transporter.sendMail({
          from: message.from,
          to: message.to,
          subject: message.subject,
          text: message.text,
          html: message.html,
        });
        return { sent: true, skipped: false };
      }

      const response = await fetch(transport.webhook.url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(transport.webhook.token
            ? { Authorization: `Bearer ${transport.webhook.token}` }
            : {}),
        },
        body: JSON.stringify(message),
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

function readSmtpConfig(config: ConfigService): SmtpConfig | null {
  const host = config.get<string>('MAIL_HOST')?.trim();
  const user = config.get<string>('MAIL_USER')?.trim();
  const pass = config.get<string>('MAIL_PASS')?.trim();
  // SMTP считается настроенным только целиком: хост и учётные данные.
  // Иначе (например, задан один MAIL_HOST) откатываемся на HTTP-шлюз.
  if (!host || !user || !pass) {
    return null;
  }

  const portRaw = config.get<string>('MAIL_PORT')?.trim();
  const port = portRaw ? Number(portRaw) : 465;
  const secureRaw = config.get<string>('MAIL_SECURE')?.trim().toLowerCase();
  // По умолчанию secure=true на 465 (implicit TLS) и false на 587 (STARTTLS).
  const secure = secureRaw ? secureRaw === 'true' : port === 465;

  return {
    host,
    port: Number.isFinite(port) ? port : 465,
    secure,
    user,
    pass,
  };
}

function readWebhookConfig(config: ConfigService): WebhookConfig | null {
  const url = config.get<string>('MAIL_WEBHOOK_URL')?.trim();
  if (!url) {
    return null;
  }
  return { url, token: config.get<string>('MAIL_WEBHOOK_TOKEN')?.trim() || null };
}

function describeError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
