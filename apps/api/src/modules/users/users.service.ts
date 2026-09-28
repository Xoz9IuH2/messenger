import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { User } from './user.entity.js';

/** Имя для сравнения: как ввёл — хранится, для сравнения — всегда нижний регистр. */
export function toUsernameLower(username: string): string {
  return username.trim().toLowerCase();
}

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
  ) {}

  async createUser(username: string, passwordHash: string): Promise<User> {
    const user = this.userRepository.create({
      username: username.trim(),
      usernameLower: toUsernameLower(username),
      passwordHash,
    });
    return this.userRepository.save(user);
  }

  /** Поиск без учёта регистра: и `Alice`, и `alice` найдут одного человека. */
  async findByUsername(username: string): Promise<User | null> {
    return this.userRepository.findOneBy({ usernameLower: toUsernameLower(username) });
  }

  async findById(id: string): Promise<User | null> {
    return this.userRepository.findOneBy({ id });
  }

  /** Многие пользователи сразу — чтобы одним запросом найти, кого из списка нет. */
  async findByUsernames(usernames: string[]): Promise<User[]> {
    if (usernames.length === 0) {
      return [];
    }
    return this.userRepository.findBy({
      usernameLower: In(usernames.map(toUsernameLower)),
    });
  }
}
