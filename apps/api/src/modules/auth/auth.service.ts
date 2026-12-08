import { ConflictException, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { LoginResponse, User as SharedUser } from '@messenger/shared';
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

  async register(username: string, password: string, email?: string): Promise<SharedUser> {
    const existingUser = await this.usersService.findByUsername(username);
    if (existingUser) {
      throw new ConflictException('Пользователь с таким username уже есть');
    }

    const passwordHash = await bcrypt.hash(password, 10);
    // Email необязателен: старые клиенты присылают только username/password.
    const user = await this.usersService.createUser(username, passwordHash, email);

    // Каждый новый участник сразу попадает в общую комнату general:
    // так правило «историю видят только участники чата» работает одинаково
    // и для общей комнаты, и для лички.
    await this.roomsService.joinGeneral(user.id);

    return this.toSharedUser(user);
  }

  async login(username: string, password: string): Promise<LoginResponse> {
    const user = await this.usersService.findByUsername(username);
    // Одинаковая ошибка и на «нет такого юзера», и на «неверный пароль»:
    // иначе можно перебором выяснить, какие username вообще существуют.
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
      // Версия сессии позволяет мгновенно отозвать старые токены после
      // сброса пароля: guard сравнит её с текущей в базе.
      tokenVersion: user.tokenVersion,
    });

    return { accessToken, user: this.toSharedUser(user) };
  }

  private toSharedUser(user: { id: string; username: string; createdAt: Date }): SharedUser {
    return {
      id: user.id,
      username: user.username,
      createdAt: user.createdAt.toISOString(),
    };
  }
}
