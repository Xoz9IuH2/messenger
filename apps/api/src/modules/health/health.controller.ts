import { Controller, Get } from '@nestjs/common';

/**
 * Проверка живости API. Без токена и без БД: только «сервер отвечает».
 * Нужен, чтобы быстро понять, поднялся ли бэк, не логинясь и не гадая.
 */
@Controller('health')
export class HealthController {
  @Get()
  health(): { ok: true } {
    return { ok: true };
  }
}
