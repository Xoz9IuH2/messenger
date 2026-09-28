import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import type { AuthUser, Room, RoomMember } from '@messenger/shared';
import { CurrentUser } from '../../common/auth/current-user.decorator.js';
import { JwtAuthGuard } from '../../common/auth/jwt-auth.guard.js';
import { RoomsService } from './rooms.service.js';

@Controller('rooms')
@UseGuards(JwtAuthGuard)
export class RoomsController {
  constructor(private readonly roomsService: RoomsService) {}

  @Get()
  list(@CurrentUser() user: AuthUser): Room[] {
    return this.roomsService.listForUser(user.id);
  }

  @Get(':id')
  get(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser): Room {
    return this.roomsService.getRoomForMember(id, user.id);
  }

  @Post('direct')
  createDirect(@Body() body: { username: string }, @CurrentUser() user: AuthUser): Room {
    return this.roomsService.createDirectRoom(user.id, body.username);
  }

  @Get(':id/members')
  listMembers(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
  ): RoomMember[] {
    return this.roomsService.listMembers(id, user.id);
  }

  @Post(':id/members')
  addMember(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { username: string },
    @CurrentUser() user: AuthUser,
  ): RoomMember {
    return this.roomsService.addMember(id, user.id, body.username);
  }
}
