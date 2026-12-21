import { Limits } from '@messenger/shared';
import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsEmail,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

/** Обрезает пробелы по краям до валидации: «  ab  » это тот же поиск, что «ab». */
const trim = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;

/** ?q=al — поиск людей для начала лички. */
export class SearchUsersQueryDto {
  @Transform(trim)
  @IsString({ message: 'q должен быть строкой' })
  @MinLength(Limits.searchMinQuery, {
    message: `Ищи от ${Limits.searchMinQuery} символов: так быстрее и не сольёт весь список`,
  })
  @MaxLength(Limits.usernameMax, { message: 'q слишком длинный' })
  q!: string;
}

/**
 * PATCH /users/me/phone.
 * Номер принимаем как есть (с пробелами, скобками, дефисами): нормализует
 * и хэширует сервер. Открытый номер никуда не сохраняется.
 */
export class SetPhoneDto {
  @Transform(trim)
  @IsString({ message: 'phone должен быть строкой' })
  @MaxLength(64, { message: 'phone слишком длинный' })
  phone!: string;
}

/**
 * PATCH /users/me/email.
 * Нужен существующим аккаунтам, созданным до появления email: без привязки
 * почты восстановить пароль невозможно.
 */
export class SetEmailDto {
  @Transform(trim)
  @IsString({ message: 'email должен быть строкой' })
  @IsEmail({}, { message: 'Некорректный email' })
  @MaxLength(Limits.emailMax, { message: `email должен быть не длиннее ${Limits.emailMax} символов` })
  email!: string;
}

/**
 * Приводим хэши к нижнему регистру до валидации: клиент может прислать hex
 * в верхнем регистре, для sha256 это тот же хэш.
 */
const normalizeHashes = ({ value }: { value: unknown }): unknown =>
  Array.isArray(value)
    ? value.map((item) => (typeof item === 'string' ? item.trim().toLowerCase() : item))
    : value;

/**
 * POST /users/contacts: хэши номеров из телефонной книги.
 * Возвращаем только тех, кто зарегистрирован, и только id + username.
 */
export class ContactsDto {
  @Transform(normalizeHashes)
  @IsArray({ message: 'hashes должен быть массивом' })
  @ArrayMinSize(1, { message: 'hashes не может быть пустым' })
  @ArrayMaxSize(Limits.contactsMaxHashes, {
    message: `За один раз можно проверить не больше ${Limits.contactsMaxHashes} хэшей`,
  })
  @IsString({ each: true, message: 'hashes: каждый элемент должен быть строкой' })
  @Matches(/^[0-9a-f]{64}$/, {
    each: true,
    message: 'hashes: каждый элемент — sha256 в hex (64 символа)',
  })
  hashes!: string[];
}

/**
 * POST /contacts — сохранить найденных людей за аккаунтом.
 * Список id идемпотентно мержится: повторная отправка не создаёт дублей.
 */
export class SyncContactsDto {
  @IsArray({ message: 'userIds должен быть массивом' })
  @ArrayMaxSize(Limits.contactsSyncMax, {
    message: `За один раз можно сохранить не больше ${Limits.contactsSyncMax} контактов`,
  })
  @IsUUID(undefined, { each: true, message: 'userIds: каждый элемент — uuid' })
  userIds!: string[];
}

/** PATCH /users/me/avatar — относительный URL загруженного изображения или null. */
export class SetAvatarDto {
  /** null — убрать аватар и вернуться к инициалам. */
  @IsOptional()
  @IsString({ message: 'avatarUrl должен быть строкой или null' })
  @MaxLength(255, { message: 'avatarUrl слишком длинный' })
  @Matches(/^\/uploads\/[A-Za-z0-9._-]+$/, {
    message: 'avatarUrl должен быть путём загруженного файла /uploads/...',
  })
  avatarUrl!: string | null;
}

/** DELETE /users/me — удаление аккаунта подтверждается паролем. */
export class DeleteAccountDto {
  @Transform(trim)
  @IsString({ message: 'password должен быть строкой' })
  @MinLength(1, { message: 'Введите пароль' })
  password!: string;
}
