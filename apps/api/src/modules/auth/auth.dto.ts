import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsString,
  Length,
  MaxLength,
  MinLength,
  Matches,
} from 'class-validator';
import { Limits } from '@messenger/shared';

/** Обрезает пробелы по краям до того, как начнётся валидация. */
export const trimString = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;

export class RegisterDto {
  @Transform(trimString)
  @IsString({ message: 'username должен быть строкой' })
  @Length(Limits.usernameMin, Limits.usernameMax, {
    message: `username должен быть от ${Limits.usernameMin} до ${Limits.usernameMax} символов`,
  })
  @Matches(/^[a-zA-Z0-9_.-]+$/, {
    message: 'username: только латиница, цифры и символы _ . -',
  })
  username!: string;

  @IsString({ message: 'password должен быть строкой' })
  @MinLength(Limits.passwordMin, {
    message: `password должен быть минимум ${Limits.passwordMin} символов`,
  })
  @MaxLength(Limits.passwordMax, {
    message: `password должен быть максимум ${Limits.passwordMax} символов`,
  })
  password!: string;

  /**
   * Email обязателен: без него не работает восстановление пароля.
   * Пустое значение или неверный формат — 400.
   */
  @Transform(trimString)
  @IsString({ message: 'email должен быть строкой' })
  @IsEmail({}, { message: 'Некорректный email' })
  @MaxLength(Limits.emailMax, {
    message: `email должен быть не длиннее ${Limits.emailMax} символов`,
  })
  email!: string;
}

export class LoginDto {
  /**
   * Идентификатор входа: имя пользователя или email. Поле исторически
   * называется username, но принимает и почту — сервер сам определит, что это.
   * Верхняя граница — emailMax, чтобы прошёл адрес целиком.
   */
  @Transform(trimString)
  @IsString({ message: 'username должен быть строкой' })
  @Length(Limits.usernameMin, Limits.emailMax, {
    message: `username должен быть от ${Limits.usernameMin} до ${Limits.emailMax} символов`,
  })
  username!: string;

  @IsString({ message: 'password должен быть строкой' })
  @MinLength(1, { message: 'password не может быть пустым' })
  @MaxLength(Limits.passwordMax)
  password!: string;
}

/**
 * POST /auth/forgot-password — запросить письмо со ссылкой.
 * Ответ всегда одинаковый, поэтому существование аккаунта не угадывается.
 */
export class ForgotPasswordDto {
  @Transform(trimString)
  @IsString({ message: 'email должен быть строкой' })
  @IsEmail({}, { message: 'Некорректный email' })
  @MaxLength(Limits.emailMax, {
    message: `email должен быть не длиннее ${Limits.emailMax} символов`,
  })
  email!: string;
}

/**
 * POST /auth/reset-password — применить токен из письма.
 * Пароль проверяется теми же Limits, что и при регистрации.
 */
export class ResetPasswordDto {
  @Transform(trimString)
  @IsString({ message: 'token должен быть строкой' })
  @MinLength(16, { message: 'token слишком короткий' })
  @MaxLength(256, { message: 'token слишком длинный' })
  token!: string;

  @IsString({ message: 'password должен быть строкой' })
  @MinLength(Limits.passwordMin, {
    message: `password должен быть минимум ${Limits.passwordMin} символов`,
  })
  @MaxLength(Limits.passwordMax, {
    message: `password должен быть максимум ${Limits.passwordMax} символов`,
  })
  password!: string;
}

/** POST /auth/qr/approve — телефон подтверждает вход по коду из QR. */
export class QrApproveDto {
  @Transform(trimString)
  @IsString({ message: 'code должен быть строкой' })
  @Length(16, 128, { message: 'code неверной длины' })
  @Matches(/^[A-Za-z0-9_-]+$/, { message: 'code: недопустимые символы' })
  code!: string;
}

/** GET /auth/qr/status — параметры опроса статуса браузером. */
export class QrStatusQueryDto {
  @Transform(trimString)
  @IsString({ message: 'code должен быть строкой' })
  @Length(16, 128, { message: 'code неверной длины' })
  code!: string;

  @Transform(trimString)
  @IsString({ message: 'secret должен быть строкой' })
  @Length(16, 128, { message: 'secret неверной длины' })
  secret!: string;
}
