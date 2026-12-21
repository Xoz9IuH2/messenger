import { Limits } from '@messenger/shared';
import {
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Length,
  Max,
  Min,
} from 'class-validator';

/**
 * Тело `POST /attachments`. Файл передаётся в base64 (поле `data`), поэтому
 * не тянем multipart-парсер: заголовков и границ меньше, а клиенту проще.
 * Ограничение размера задаётся лимитом тела запроса и проверкой в сервисе.
 */
export class UploadAttachmentDto {
  @IsString({ message: 'name должен быть строкой' })
  @Length(1, 255, { message: 'Имя файла от 1 до 255 символов' })
  name!: string;

  @IsString({ message: 'mime должен быть строкой' })
  @Length(1, 128, { message: 'mime от 1 до 128 символов' })
  mime!: string;

  /** Содержимое файла в base64 (можно с префиксом data-URL). */
  @IsString({ message: 'data должен быть строкой' })
  @IsNotEmpty({ message: 'Файл пустой' })
  data!: string;

  /** `file` — обычный файл, `voice` — голосовое сообщение. По умолчанию `file`. */
  @IsOptional()
  @IsIn(['file', 'voice'], { message: 'kind должен быть file или voice' })
  kind?: 'file' | 'voice';

  /** Длительность аудио/голосового в миллисекундах (необязательно). */
  @IsOptional()
  @IsInt({ message: 'durationMs должен быть целым числом' })
  @Min(1, { message: 'durationMs должен быть больше нуля' })
  @Max(Limits.attachmentDurationMaxMs, { message: 'Слишком длинное аудио или видео' })
  durationMs?: number;
}
