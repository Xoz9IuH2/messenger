import {
  ConflictException,
  Injectable,
  UnauthorizedException,
  BadRequestException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { randomUUID } from 'node:crypto';
import * as bcrypt from 'bcryptjs';
import type { AuthResponse, User as SharedUser } from '@messenger/shared';

interface StoredUser {
  id: string;
  username: string;
  usernameKey: string;
  passwordHash: string;
  createdAt: Date;
}

function normalizeUsername(username: string): string {
  return username.trim();
}

function usernameKey(username: string): string {
  return normalizeUsername(username).toLowerCase();
}

@Injectable()
export class AuthService {
  private readonly users = new Map<string, StoredUser>();

  constructor(private readonly jwt: JwtService) {}

  async register(username: string, password: string): Promise<SharedUser> {
    const cleanUsername = this.assertCredentials(username, password);
    const key = usernameKey(cleanUsername);
    if (this.users.has(key)) {
      throw new ConflictException('User already exists');
    }

    const user: StoredUser = {
      id: randomUUID(),
      username: cleanUsername,
      usernameKey: key,
      passwordHash: await bcrypt.hash(password, 10),
      createdAt: new Date(),
    };
    this.users.set(key, user);
    return this.toShared(user);
  }

  async login(username: string, password: string): Promise<AuthResponse> {
    const cleanUsername = this.assertCredentials(username, password);
    const user = this.users.get(usernameKey(cleanUsername));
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

  private assertCredentials(username: string, password: string): string {
    const cleanUsername = normalizeUsername(username ?? '');
    if (cleanUsername.length < 3 || cleanUsername.length > 32) {
      throw new BadRequestException('Username must be 3-32 characters');
    }
    if (!/^[a-zA-Z0-9_]+$/.test(cleanUsername)) {
      throw new BadRequestException('Username may contain only letters, numbers and _');
    }
    if (typeof password !== 'string' || password.length < 6) {
      throw new BadRequestException('Password must be at least 6 characters');
    }
    return cleanUsername;
  }

  private toShared(user: StoredUser): SharedUser {
    return {
      id: user.id,
      username: user.username,
      createdAt: user.createdAt.toISOString(),
    };
  }
}
