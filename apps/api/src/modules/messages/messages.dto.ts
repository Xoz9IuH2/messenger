import { Limits } from '@messenger/shared';
import { Transform, Type } from 'class-transformer';
import {
  IsInt,
  IsISO8601,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Max,
  Min,
} from 'class-validator';

/**
 * ?limit=50&before=2026-09-26T12:00:00.000Z
 * before — курсор: отдаём сообщения строго старше указанного времени.
 */
export class HistoryQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'limit должен быть целым числом' })
  @Min(1)
  @Max(Limits.historyMaxLimit, { message: `limit не может быть больше ${Limits.historyMaxLimit}` })
  limit: number = Limits.historyDefaultLimit;

  @IsOptional()
  @IsISO8601({}, { message: 'before должен быть датой в формате ISO 8601' })
  before?: string;
}

/** Тело `PATCH /rooms/:roomId/messages/:id`: новое содержимое своего сообщения. */
export class EditMessageDto {
  @IsString({ message: 'text должен быть строкой' })
  @Length(1, Limits.messageMax, {
    message: `Сообщение должно быть от 1 до ${Limits.messageMax} символов`,
  })
  text!: string;
}

/** Тело `POST /rooms/:roomId/messages/:id/reactions`: эмодзи реакции. */
export class ReactionDto {
  @IsString({ message: 'emoji должен быть строкой' })
  @Length(1, 16, { message: 'Некорректный эмодзи' })
  emoji!: string;
}

/** Тело `POST /rooms/:roomId/messages/:id/forward`: куда переслать. */
export class ForwardMessageDto {
  @IsUUID(undefined, { message: 'toRoomId должен быть UUID' })
  toRoomId!: string;
}

/** `GET /messages/search?q=&limit=`: поиск по сообщениям пользователя. */
export class SearchMessagesQueryDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: 'q должен быть строкой' })
  @Length(Limits.searchMessagesMin, Limits.searchMessagesMaxLength, {
    message: `Поисковый запрос должен быть от ${Limits.searchMessagesMin} до ${Limits.searchMessagesMaxLength} символов`,
  })
  q!: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'limit должен быть целым числом' })
  @Min(1)
  @Max(Limits.searchMessagesMaxLimit, {
    message: `limit не может быть больше ${Limits.searchMessagesMaxLimit}`,
  })
  limit: number = Limits.searchMessagesLimit;
}
