import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import { WsEvents, type AuthUser, type Room, type RoomMember } from '@messenger/shared';
import { CurrentUser } from '../../common/auth/current-user.decorator.js';
import { JwtAuthGuard } from '../../common/auth/jwt-auth.guard.js';
import { ChatGateway } from '../chat/chat.gateway.js';
import { AddRoomMemberDto, CreateDirectRoomDto } from './rooms.dto.js';
import { RoomsService } from './rooms.service.js';

@Controller('rooms')
@UseGuards(JwtAuthGuard)
export class RoomsController {
  constructor(
    private readonly roomsService: RoomsService,
    private readonly chatGateway: ChatGateway,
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
    await this.roomsService.deleteRoom(id, user.id);
    this.chatGateway.server.to(id).emit(WsEvents.RoomDeleted, { roomId: id });
  }
}
