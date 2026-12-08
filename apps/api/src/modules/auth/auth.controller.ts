import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  UseGuards,
} from '@nestjs/common';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import type { LoginResponse, User as SharedUser } from '@messenger/shared';
import { ForgotPasswordDto, LoginDto, RegisterDto, ResetPasswordDto } from './auth.dto.js';
import { AuthService } from './auth.service.js';
import { PasswordResetService } from './password-reset.service.js';

@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly passwordReset: PasswordResetService,
  ) {}

  @Post('register')
  register(@Body() body: RegisterDto): Promise<SharedUser> {
    return this.authService.register(body.username, body.password, body.email);
  }

  @Post('login')
  login(@Body() body: LoginDto): Promise<LoginResponse> {
    return this.authService.login(body.username, body.password);
  }

  /**
   * POST /auth/forgot-password { email }
   *
   * Всегда 204, даже если аккаунта с таким email нет: иначе перебором
   * можно выяснить, кто зарегистрирован. Письмо уходит только владельцу.
   *
   * 10 запросов в минуту с одного IP: защита от спама по чужому ящику.
   */
  @Post('forgot-password')
  @HttpCode(HttpStatus.NO_CONTENT)
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  async forgotPassword(@Body() body: ForgotPasswordDto): Promise<void> {
    await this.passwordReset.request(body.email);
  }

  /**
   * POST /auth/reset-password { token, password }
   *
   * Токен одноразовый и живёт ограниченное время. После успешной смены
   * пароля все старые access-токены перестают действовать — нужен новый вход.
   *
   * 10 попыток в минуту: токен длинный, но лишний перебор ни к чему.
   */
  @Post('reset-password')
  @HttpCode(HttpStatus.NO_CONTENT)
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  async resetPassword(@Body() body: ResetPasswordDto): Promise<void> {
    await this.passwordReset.reset(body.token, body.password);
  }
}
