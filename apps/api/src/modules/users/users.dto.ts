import { Limits } from '@messenger/shared';
import { Transform } from 'class-transformer';
import { IsString, MaxLength, MinLength } from 'class-validator';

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
