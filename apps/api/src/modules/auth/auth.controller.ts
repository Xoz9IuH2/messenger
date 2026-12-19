import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import type {
  AuthUser,
  LoginResponse,
  QrLoginStartResponse,
  QrLoginStatusResponse,
  User as SharedUser,
} from '@messenger/shared';
import { CurrentUser } from '../../common/auth/current-user.decorator.js';
import { JwtAuthGuard } from '../../common/auth/jwt-auth.guard.js';
import {
  ForgotPasswordDto,
  LoginDto,
  QrApproveDto,
  QrStatusQueryDto,
  RegisterDto,
  ResetPasswordDto,
} from './auth.dto.js';
import { AuthService } from './auth.service.js';
import { PasswordResetService } from './password-reset.service.js';
import { QrLoginService } from './qr-login.service.js';

@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly passwordReset: PasswordResetService,
    private readonly qrLogin: QrLoginService,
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

  /**
   * POST /auth/change-password/request — запрос смены пароля из настроек.
   *
   * Пользователь авторизован, но подтверждение всё равно идёт на email:
   * токен помечен kind='change' и не подходит для сброса пароля.
   * 204 — письмо отправлено (или email не задан — тогда 400).
   */
  @Post('change-password/request')
  @HttpCode(HttpStatus.NO_CONTENT)
  @UseGuards(JwtAuthGuard, ThrottlerGuard)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  async requestPasswordChange(@CurrentUser() user: AuthUser): Promise<void> {
    await this.passwordReset.requestChange(user.id);
  }

  /**
   * POST /auth/change-password/confirm { token, password } — применить смену.
   *
   * После успеха все сессии отзываются: старые токены перестают работать.
   */
  @Post('change-password/confirm')
  @HttpCode(HttpStatus.NO_CONTENT)
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  async confirmPasswordChange(@Body() body: ResetPasswordDto): Promise<void> {
    await this.passwordReset.change(body.token, body.password);
  }

  // --- Вход по QR-коду: браузер создаёт запрос, телефон подтверждает ---

  /**
   * POST /auth/qr/create — браузер просит код для QR.
   * Возвращает `code` (рисуется в QR) и `secret` (остаётся у браузера).
   */
  @Post('qr/create')
  @HttpCode(HttpStatus.CREATED)
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  createQr(): Promise<QrLoginStartResponse> {
    return this.qrLogin.create();
  }

  /**
   * GET /auth/qr/status?code=&secret= — опрос статуса браузером.
   * При подтверждении возвращает токен ровно один раз.
   * Не троттлим: браузер опрашивает раз в пару секунд.
   */
  @Get('qr/status')
  statusQr(@Query() query: QrStatusQueryDto): Promise<QrLoginStatusResponse> {
    return this.qrLogin.status(query.code, query.secret);
  }

  /** POST /auth/qr/approve { code } — телефон (под JWT) подтверждает вход. */
  @Post('qr/approve')
  @HttpCode(HttpStatus.NO_CONTENT)
  @UseGuards(JwtAuthGuard)
  async approveQr(
    @Body() body: QrApproveDto,
    @CurrentUser() user: AuthUser,
  ): Promise<void> {
    await this.qrLogin.approve(body.code, user.id);
  }
}
