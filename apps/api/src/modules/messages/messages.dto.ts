import { Limits } from '@messenger/shared';
import { Transform, Type } from 'class-transformer';
import {
  IsIn,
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

/** Тело `POST /rooms/:roomId/messages/:id/forward`: куда переслать (и подпись). */
export class ForwardMessageDto {
  @IsUUID(undefined, { message: 'toRoomId должен быть UUID' })
  toRoomId!: string;

  /** Необязательная подпись: если задана, заменяет исходный текст. */
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: 'caption должен быть строкой' })
  @Length(1, Limits.messageMax, {
    message: `Подпись должна быть от 1 до ${Limits.messageMax} символов`,
  })
  caption?: string;
}

/** `DELETE /rooms/:roomId/messages/:id?scope=me|all`: у себя или у всех. */
export class DeleteMessageQueryDto {
  @IsOptional()
  @IsIn(['me', 'all'], { message: 'scope должен быть me или all' })
  scope: 'me' | 'all' = 'all';
}

/** `GET /rooms/:roomId/messages/gallery?filter=media|files|links`: галерея чата. */
export class GalleryQueryDto {
  @IsOptional()
  @IsIn(['media', 'files', 'links'], {
    message: 'filter должен быть media, files или links',
  })
  filter: 'media' | 'files' | 'links' = 'media';

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'limit должен быть целым числом' })
  @Min(1)
  @Max(200)
  limit: number = 100;
}

/** `GET /messages/search?q=&limit=&filter=`: поиск по сообщениям пользователя. */
export class SearchMessagesQueryDto {
  /** Текст запроса. Для фильтров `media`/`files`/`links` может быть пустым. */
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: 'q должен быть строкой' })
  @Length(Limits.searchMessagesMin, Limits.searchMessagesMaxLength, {
    message: `Поисковый запрос должен быть от ${Limits.searchMessagesMin} до ${Limits.searchMessagesMaxLength} символов`,
  })
  q?: string;

  /** `all` — по тексту; `media` — фото и видео; `files` — документы; `links` — ссылки. */
  @IsOptional()
  @IsIn(['all', 'media', 'files', 'links'], {
    message: 'filter должен быть all, media, files или links',
  })
  filter: 'all' | 'media' | 'files' | 'links' = 'all';

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'limit должен быть целым числом' })
  @Min(1)
  @Max(Limits.searchMessagesMaxLimit, {
    message: `limit не может быть больше ${Limits.searchMessagesMaxLimit}`,
  })
  limit: number = Limits.searchMessagesLimit;
}
