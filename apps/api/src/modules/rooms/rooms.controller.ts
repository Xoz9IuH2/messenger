import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import type { AuthUser, Room, RoomMember } from '@messenger/shared';
import { CurrentUser } from '../../common/auth/current-user.decorator.js';
import { JwtAuthGuard } from '../../common/auth/jwt-auth.guard.js';
import {
  AddRoomMemberDto,
  CreateDirectRoomDto,
  CreateGroupRoomDto,
  RenameRoomDto,
} from './rooms.dto.js';
import { RoomsService } from './rooms.service.js';

export const ROOM_READ_EVENT = 'room.read';
export interface RoomReadEvent {
  roomId: string;
  userId: string;
  messageIds: string[];
  readAt: string;
}

@Controller('rooms')
@UseGuards(JwtAuthGuard)
export class RoomsController {
  constructor(
    private readonly roomsService: RoomsService,
    private readonly events: EventEmitter2,
  ) {}

  /** Все чаты, в которых я состою: общая комната + мои лички. */
  @Get()
  list(@CurrentUser() user: AuthUser): Promise<Room[]> {
    return this.roomsService.listForUser(user.id);
  }

  @Get(':id')
  get(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser): Promise<Room> {
    return this.roomsService.getRoomForMember(id, user.id);
  }

  /** Личка с другим человеком. Повторный вызов вернёт тот же чат. */
  @Post('direct')
  createDirect(@Body() body: CreateDirectRoomDto, @CurrentUser() user: AuthUser): Promise<Room> {
    return this.roomsService.createDirectRoom(user.id, body.username);
  }

  /** Групповой чат: название + сразу список участников по username. */
  @Post('group')
  createGroup(@Body() body: CreateGroupRoomDto, @CurrentUser() user: AuthUser): Promise<Room> {
    return this.roomsService.createGroupRoom(user.id, body.name, body.memberUsernames);
  }

  /** Переименовать группу (только владелец). */
  @Patch(':id')
  rename(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: RenameRoomDto,
    @CurrentUser() user: AuthUser,
  ): Promise<Room> {
    return this.roomsService.renameRoom(id, user.id, body.name);
  }

  /** Отметить чат прочитанным: счётчик непрочитанных обнуляется. */
  @Post(':id/read')
  @HttpCode(HttpStatus.NO_CONTENT)
  async markRead(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
  ): Promise<void> {
    const messageIds = await this.roomsService.markRead(id, user.id);
    if (messageIds.length > 0) {
      this.events.emit(ROOM_READ_EVENT, {
        roomId: id,
        userId: user.id,
        messageIds,
        readAt: new Date().toISOString(),
      } satisfies RoomReadEvent);
    }
  }

  /** Настройки чата для меня: закрепить/открепить, mute/unmute. */
  @Patch(':id/settings')
  async updateSettings(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { pinned?: boolean; muted?: boolean },
    @CurrentUser() user: AuthUser,
  ): Promise<Room> {
    return this.roomsService.updateSettings(id, user.id, body);
  }

  @Get(':id/members')
  listMembers(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
  ): Promise<RoomMember[]> {
    return this.roomsService.listMembers(id, user.id);
  }

  @Post(':id/members')
  @HttpCode(HttpStatus.CREATED)
  addMember(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: AddRoomMemberDto,
    @CurrentUser() user: AuthUser,
  ): Promise<RoomMember> {
    return this.roomsService.addMember(id, user.id, body.username);
  }

  /** Выйти из чата (targetUserId = свой id) или кинуть участника (владелец). */
  @Delete(':id/members/:userId')
  @HttpCode(HttpStatus.NO_CONTENT)
  async removeMember(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('userId', ParseUUIDPipe) userId: string,
    @CurrentUser() user: AuthUser,
  ): Promise<void> {
    await this.roomsService.removeMember(id, user.id, userId);
  }

  /** Мягкое удаление чата: пропадает из списков, записи остаются в БД. */
  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async deleteRoom(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
  ): Promise<void> {
    // Рассылку room:deleted делает ChatGateway: он слушает внутреннее
    // событие и сам отправляет его всем участникам комнаты.
    await this.roomsService.deleteRoom(id, user.id);
  }
}
