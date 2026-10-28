import { BadRequestException, ConflictException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Limits, normalizePhone, type UserPreview } from '@messenger/shared';
import { In, QueryFailedError, Repository } from 'typeorm';
import { hashPhone } from './phone-hash.js';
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

  /**
   * Привязка телефона: нормализуем и хэшируем.
   * Открытый номер не сохраняем и не логируем — в базе только хэш.
   */
  async setPhone(userId: string, phone: string): Promise<void> {
    const phoneHash = toPhoneHashOrBadRequest(phone);

    try {
      await this.userRepository.update({ id: userId }, { phoneHash });
    } catch (error) {
      // Гонка двух аккаунтов на один номер: в базе unique-индекс.
      if (isUniqueViolation(error)) {
        throw new ConflictException('Этот номер уже привязан к другому аккаунту');
      }
      throw error;
    }
  }

  /**
   * Импорт контактов: по хэшам телефонов находим зарегистрированных людей.
   * Возвращаем только id и username — ни телефонов, ни хэшей наружу не отдаём.
   * Себя из результата исключаем: свой номер в чужой телефонной книге не нужен.
   */
  async findContactsByHashes(requesterId: string, hashes: string[]): Promise<UserPreview[]> {
    const requester = await this.userRepository.findOneBy({ id: requesterId });
    if (!requester?.phoneHash) {
      throw new BadRequestException('Сначала задайте свой номер телефона: PATCH /users/me/phone');
    }

    // Клиент мог прислать дубли — в SQL они не нужны.
    const uniqueHashes = [...new Set(hashes)];
    if (uniqueHashes.length === 0) {
      return [];
    }

    // Алиас u, а не user: user — зарезервированное слово Postgres.
    const found = await this.userRepository
      .createQueryBuilder('u')
      .select(['u.id', 'u.username'])
      .where('u."phoneHash" IN (:...hashes)', { hashes: uniqueHashes })
      .andWhere('u.id <> :requesterId', { requesterId })
      .orderBy('u."usernameLower"', 'ASC')
      .limit(Limits.contactsMaxHashes)
      .getMany();

    return found.map((user) => ({ id: user.id, username: user.username }));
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

/** Postgres отдаёт код нарушения unique-индекса как 23505. */
function isUniqueViolation(error: unknown): boolean {
  return (
    error instanceof QueryFailedError && (error.driverError as { code?: string }).code === '23505'
  );
}

/**
 * Нормализует и хэширует телефон. Ошибку нормализации превращаем в 400,
 * чтобы клиент видел понятный текст, а не 500. Открытый номер в текст
 * ошибки не попадает — только пример формата.
 */
function toPhoneHashOrBadRequest(phone: string): string {
  try {
    return hashPhone(normalizePhone(phone));
  } catch {
    throw new BadRequestException('Некорректный номер телефона. Пример: +7 900 123-45-67');
  }
}
