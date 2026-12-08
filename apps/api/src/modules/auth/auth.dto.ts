import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsOptional,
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

/** Пустую строку считаем «email не передан», чтобы не ломать старых клиентов. */
const trimOptionalString = ({ value }: { value: unknown }): unknown => {
  if (typeof value !== 'string') {
    return value;
  }
  const trimmed = value.trim();
  return trimmed === '' ? undefined : trimmed;
};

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
   * Email необязателен: старые клиенты регистрируются только по username.
   * Привязать почту позже можно через PATCH /users/me/email.
   */
  @Transform(trimOptionalString)
  @IsOptional()
  @IsString({ message: 'email должен быть строкой' })
  @IsEmail({}, { message: 'Некорректный email' })
  @MaxLength(Limits.emailMax, {
    message: `email должен быть не длиннее ${Limits.emailMax} символов`,
  })
  email?: string;
}

export class LoginDto {
  @Transform(trimString)
  @IsString({ message: 'username должен быть строкой' })
  @Length(Limits.usernameMin, Limits.usernameMax, {
    message: `username должен быть от ${Limits.usernameMin} до ${Limits.usernameMax} символов`,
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
