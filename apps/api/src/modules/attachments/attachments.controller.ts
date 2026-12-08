import { Body, Controller, Post, UseGuards } from '@nestjs/common';
import type { Attachment, AuthUser } from '@messenger/shared';
import { CurrentUser } from '../../common/auth/current-user.decorator.js';
import { JwtAuthGuard } from '../../common/auth/jwt-auth.guard.js';
import { UploadAttachmentDto } from './attachments.dto.js';
import { AttachmentsService } from './attachments.service.js';

/** Загрузка вложений. Скачивание — обычная статика под `/uploads/`. */
@Controller('attachments')
@UseGuards(JwtAuthGuard)
export class AttachmentsController {
  constructor(private readonly attachments: AttachmentsService) {}

  @Post()
  upload(
    @Body() body: UploadAttachmentDto,
    @CurrentUser() user: AuthUser,
  ): Promise<Attachment> {
    return this.attachments.save(user.id, body);
  }
}
