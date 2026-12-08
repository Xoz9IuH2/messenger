import { Limits } from '@messenger/shared';
import { Type } from 'class-transformer';
import {
  IsInt,
  IsISO8601,
  IsOptional,
  IsString,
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
