import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';

export interface StoredUser {
  id: string;
  username: string;
  usernameKey: string;
  passwordHash: string;
  createdAt: Date;
}

@Injectable()
export class UsersService {
  private readonly users = new Map<string, StoredUser>();

  createUser(username: string, passwordHash: string): StoredUser {
    const user: StoredUser = {
      id: randomUUID(),
      username,
      usernameKey: username.toLowerCase(),
      passwordHash,
      createdAt: new Date(),
    };
    this.users.set(user.usernameKey, user);
    return user;
  }

  findByUsername(username: string): StoredUser | null {
    return this.users.get(username.trim().toLowerCase()) ?? null;
  }

  findById(id: string): StoredUser | null {
    for (const user of this.users.values()) {
      if (user.id === id) return user;
    }
    return null;
  }

  search(query: string, excludeUserId: string, limit: number): StoredUser[] {
    const needle = query.trim().toLowerCase();
    return [...this.users.values()]
      .filter((user) => user.id !== excludeUserId && user.usernameKey.includes(needle))
      .slice(0, limit);
  }
}
