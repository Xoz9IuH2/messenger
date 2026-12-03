import { Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export interface MailSendResult {
  sent: boolean;
  skipped: boolean;
  reason?: 'not-configured' | 'delivery-error';
}

interface MailConfig {
  webhookUrl: string;
  webhookToken: string | null;
  from: string;
  appUrl: string | null;
}

/**
 * Отправка писем через внешний HTTP-шлюз.
 *
 * Почему не SMTP-библиотека: проект уже живёт без тяжёлых зависимостей
 * (FCM отправляется через fetch), а на VPS почтовый шлюз можно поставить
 * отдельно. Контракт простой: POST JSON `{ from, to, subject, text, html }`.
 *
 * Правило то же, что у push: без настроенного шлюза API поднимается и
 * работает, письмо не отправляется, в лог пишется одна строка. Ошибка
 * доставки не должна превращать запрос восстановления в 500 — иначе
 * существование аккаунта начнёт угадываться по коду ответа.
 */
@Injectable()
export class EmailService implements OnModuleInit {
  private readonly logger = new Logger(EmailService.name);
  private readonly mail: MailConfig | null;

  constructor(config: ConfigService) {
    this.mail = readMailConfig(config);
  }

  onModuleInit(): void {
    if (this.mail) {
      this.logger.log('Почта включена: письма уходят через HTTP-шлюз');
    } else {
      this.logger.log(
        'MAIL_WEBHOOK_URL не задан: восстановление пароля работает, но письма не отправляются',
      );
    }
  }

  get enabled(): boolean {
    return this.mail !== null;
  }

  /**
   * Письмо со ссылкой на сброс пароля. Возвращает результат, но никогда
   * не бросает исключение наружу: запрос восстановления должен отвечать
   * одинаково независимо от состояния почтового шлюза.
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
      from: this.mail.from,
      to,
      subject: 'Aurora: восстановление пароля',
      text,
      html,
    });
  }

  private async send(message: {
    from: string;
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
      const response = await fetch(mail.webhookUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(mail.webhookToken ? { Authorization: `Bearer ${mail.webhookToken}` } : {}),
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

function readMailConfig(config: ConfigService): MailConfig | null {
  const webhookUrl = config.get<string>('MAIL_WEBHOOK_URL')?.trim();
  if (!webhookUrl) {
    return null;
  }
  return {
    webhookUrl,
    webhookToken: config.get<string>('MAIL_WEBHOOK_TOKEN')?.trim() || null,
    from: config.get<string>('MAIL_FROM')?.trim() || 'noreply@aurora.local',
    appUrl: config.get<string>('WEB_APP_URL')?.trim() || null,
  };
}

function describeError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
