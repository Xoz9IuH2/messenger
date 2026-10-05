import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Limits, type UserPreview } from '@messenger/shared';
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

  /**
   * Поиск людей, чтобы начать личку: по username, без учёта регистра.
   * Себя не возвращаем, наружу отдаём только id и username — без хеша пароля.
   */
  async search(query: string, requesterId: string): Promise<UserPreview[]> {
    const needle = query.trim().toLowerCase();
    // Алиас u, а не user: user — зарезервированное слово Postgres,
    // и обращение user."column" в сырой строке не проходит.
    const found = await this.userRepository
      .createQueryBuilder('u')
      .select(['u.id', 'u.username'])
      .where('u."usernameLower" LIKE :needle ESCAPE \'\\\'', {
        needle: `%${escapeLike(needle)}%`,
      })
      .andWhere('u.id <> :requesterId', { requesterId })
      .orderBy('u."usernameLower"', 'ASC')
      .limit(Limits.searchMaxResults)
      .getMany();

    return found.map((user) => ({ id: user.id, username: user.username }));
  }
}

/**
 * Экранируем спецсимволы LIKE, чтобы запрос `%` или `_` не превратился
 * в «найди всех». Сами спецсимволы экранируем обратным слэшем.
 */
function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (char) => `\\${char}`);
}
