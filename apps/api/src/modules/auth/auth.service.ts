import {
  BadRequestException,
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Limits, type LoginResponse, type User as SharedUser } from '@messenger/shared';
import * as bcrypt from 'bcryptjs';
import { RoomsService } from '../rooms/rooms.service.js';
import { UsersService } from '../users/users.service.js';

@Injectable()
export class AuthService {
  constructor(
    private readonly usersService: UsersService,
    private readonly jwt: JwtService,
    private readonly roomsService: RoomsService,
  ) {}

  async register(username: string, password: string): Promise<SharedUser> {
    const cleanUsername = this.assertCredentials(username, password);
    if (this.usersService.findByUsername(cleanUsername)) {
      throw new ConflictException('Пользователь с таким username уже есть');
    }
    const user = this.usersService.createUser(cleanUsername, await bcrypt.hash(password, 10));
    this.roomsService.joinGeneral(user.id);
    return this.toShared(user);
  }

  async login(username: string, password: string): Promise<LoginResponse> {
    const cleanUsername = this.assertCredentials(username, password, true);
    const user = this.usersService.findByUsername(cleanUsername);
    if (!user) {
      throw new UnauthorizedException('Invalid credentials');
    }
    const passwordOk = await bcrypt.compare(password, user.passwordHash);
    if (!passwordOk) {
      throw new UnauthorizedException('Invalid credentials');
    }
    const accessToken = await this.jwt.signAsync({
      sub: user.id,
      username: user.username,
    });
    return { accessToken, user: this.toShared(user) };
  }

  private assertCredentials(username: string, password: string, forLogin = false): string {
    const cleanUsername = (username ?? '').trim();
    if (
      cleanUsername.length < Limits.usernameMin ||
      cleanUsername.length > Limits.usernameMax
    ) {
      throw new BadRequestException(
        `username должен быть от ${Limits.usernameMin} до ${Limits.usernameMax} символов`,
      );
    }
    if (!forLogin && !/^[a-zA-Z0-9_.-]+$/.test(cleanUsername)) {
      throw new BadRequestException('username: только латиница, цифры и символы _ . -');
    }
    if (typeof password !== 'string' || password.length < (forLogin ? 1 : Limits.passwordMin)) {
      throw new BadRequestException(`password должен быть минимум ${Limits.passwordMin} символов`);
    }
    if (password.length > Limits.passwordMax) {
      throw new BadRequestException(`password должен быть максимум ${Limits.passwordMax} символов`);
    }
    return cleanUsername;
  }

  private toShared(user: { id: string; username: string; createdAt: Date }): SharedUser {
    return {
      id: user.id,
      username: user.username,
      createdAt: user.createdAt.toISOString(),
    };
  }
}
