import { Transform } from 'class-transformer';
import { IsString, Length, MaxLength, MinLength, Matches } from 'class-validator';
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
