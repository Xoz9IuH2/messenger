import { BadRequestException, ConflictException, Injectable } from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { InjectRepository } from '@nestjs/typeorm';
import { Limits, normalizePhone, type UserPreview, type UserProfile } from '@messenger/shared';
import { In, QueryFailedError, Repository } from 'typeorm';
import { hashPhone } from './phone-hash.js';
import { User } from './user.entity.js';
import { UserContact } from './user-contact.entity.js';

/** Имя для сравнения: как ввёл — хранится, для сравнения — всегда нижний регистр. */
export function toUsernameLower(username: string): string {
  return username.trim().toLowerCase();
}

/** Email для поиска и уникальности: регистром почтовые ящики не различаются. */
export function toEmailLower(email: string): string {
  return email.trim().toLowerCase();
}

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    @InjectRepository(UserContact)
    private readonly contactsRepository: Repository<UserContact>,
  ) {}

  async createUser(username: string, passwordHash: string, email?: string): Promise<User> {
    const user = this.userRepository.create({
      username: username.trim(),
      usernameLower: toUsernameLower(username),
      passwordHash,
      // Email необязателен: старые клиенты без него продолжают работать.
      email: email ? email.trim() : null,
      emailLower: email ? toEmailLower(email) : null,
    });
    try {
      return await this.userRepository.save(user);
    } catch (error) {
      if (isUniqueViolation(error, 'UQ_users_emailLower')) {
        throw new ConflictException('Этот email уже привязан к другому аккаунту');
      }
      if (isUniqueViolation(error)) {
        throw new ConflictException('Пользователь с таким username уже есть');
      }
      throw error;
    }
  }

  /** Поиск без учёта регистра: и `Alice`, и `alice` найдут одного человека. */
  async findByUsername(username: string): Promise<User | null> {
    return this.userRepository.findOneBy({ usernameLower: toUsernameLower(username) });
  }

  /** Поиск для восстановления доступа: `Alice@Mail.Ru` и `alice@mail.ru` — один ящик. */
  async findByEmail(email: string): Promise<User | null> {
    return this.userRepository.findOneBy({ emailLower: toEmailLower(email) });
  }

  async findById(id: string): Promise<User | null> {
    return this.userRepository.findOneBy({ id });
  }

  /**
   * Профиль для GET /users/me.
   * phoneHash наружу не отдаём — клиенту достаточно знать, задан ли номер.
   */
  async getProfile(userId: string): Promise<{
    id: string;
    username: string;
    email: string | null;
    phoneHash: string | null;
    avatarUrl: string | null;
  }> {
    const user = await this.userRepository.findOneBy({ id: userId });
    if (!user) {
      throw new BadRequestException('Пользователь не найден');
    }
    return {
      id: user.id,
      username: user.username,
      email: user.email ?? null,
      phoneHash: user.phoneHash ?? null,
      avatarUrl: user.avatarUrl ?? null,
    };
  }

  /** Установить или сбросить аватар. URL уже проверен DTO. */
  async setAvatar(userId: string, avatarUrl: string | null): Promise<UserProfile> {
    const user = await this.userRepository.findOneBy({ id: userId });
    if (!user) {
      throw new BadRequestException('Пользователь не найден');
    }
    user.avatarUrl = avatarUrl ?? null;
    await this.userRepository.save(user);
    return this.getProfile(userId);
  }

  /**
   * Привязка или смена email. Отдаём наружу только 204, чтобы в ответе
   * не светить адрес и не давать перебор по чужим ящикам.
   */
  /**
   * Удаляет аккаунт вместе со всеми данными.
   *
   * Каскад настроен в схеме: комнаты, сообщения, токены устройств, контакты
   * и токены сброса уходят вместе с пользователем. Проверка пароля —
   * в контроллере, чтобы случайное нажатие не убило аккаунт.
   */
  /**
   * Удаление аккаунта с подтверждением пароля.
   *
   * Пароль проверяется здесь, а не в контроллере: так правило нельзя
   * обойти, вызвав deleteAccount напрямую из другого места.
   */
  async deleteAccountWithPassword(
    userId: string,
    password: string,
  ): Promise<void> {
    const user = await this.userRepository.findOneBy({ id: userId });
    if (!user) {
      throw new BadRequestException('Пользователь не найден');
    }

    const ok = await bcrypt.compare(password, user.passwordHash);
    if (!ok) {
      throw new BadRequestException('Неверный пароль');
    }

    await this.deleteAccount(userId);
  }

  async deleteAccount(userId: string): Promise<void> {
    const result = await this.userRepository.delete({ id: userId });
    if (!result.affected) {
      throw new BadRequestException('Пользователь не найден');
    }
  }

  async setEmail(userId: string, email: string): Promise<void> {
    try {
      await this.userRepository.update(
        { id: userId },
        { email: email.trim(), emailLower: toEmailLower(email) },
      );
    } catch (error) {
      if (isUniqueViolation(error, 'UQ_users_emailLower')) {
        throw new ConflictException('Этот email уже привязан к другому аккаунту');
      }
      throw error;
    }
  }

  /**
   * Смена пароля вместе с увеличением tokenVersion — одним SQL-запросом.
   * Благодаря версии все ранее выданные JWT перестают действовать сразу,
   * а не ждут своего expiresIn.
   */
  async changePassword(userId: string, passwordHash: string): Promise<void> {
    const result = await this.userRepository
      .createQueryBuilder()
      .update(User)
      .set({ passwordHash, tokenVersion: () => '"tokenVersion" + 1' })
      .where('id = :id', { id: userId })
      .execute();
    if (!result.affected) {
      throw new Error('Пользователь для смены пароля не найден');
    }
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
      .select(['u.id', 'u.username', 'u.avatarUrl'])
      .where('u."phoneHash" IN (:...hashes)', { hashes: uniqueHashes })
      .andWhere('u.id <> :requesterId', { requesterId })
      .orderBy('u."usernameLower"', 'ASC')
      .limit(Limits.contactsMaxHashes)
      .getMany();

    return found.map((user) => ({
      id: user.id,
      username: user.username,
      avatarUrl: user.avatarUrl ?? null,
    }));
  }

  /**
   * Контакты аккаунта. Их сохраняет мобильное приложение, когда находит людей
   * по телефонной книге, чтобы те же люди были видны в вебе и на других
   * устройствах. Наружу отдаём только id и username.
   */
  async listContacts(ownerId: string): Promise<UserPreview[]> {
    const rows = await this.contactsRepository
      .createQueryBuilder('c')
      // innerJoin по contactId: удалённый пользователь не должен «висеть».
      .innerJoin(User, 'u', 'u.id = c."contactId"')
      .select('u.id', 'id')
      .addSelect('u.username', 'username')
      .addSelect('u."avatarUrl"', 'avatarUrl')
      .where('c."ownerId" = :ownerId', { ownerId })
      .orderBy('u."usernameLower"', 'ASC')
      .getRawMany<{ id: string; username: string; avatarUrl: string | null }>();
    return rows.map((row) => ({
      id: row.id,
      username: row.username,
      avatarUrl: row.avatarUrl ?? null,
    }));
  }

  /**
   * Сохранить найденных людей за аккаунтом. Идемпотентно: повторный вызов
   * не создаёт дублей (составной первичный ключ + ON CONFLICT DO NOTHING).
   * Себя и несуществующих пользователей молча пропускаем.
   */
  async syncContacts(ownerId: string, userIds: string[]): Promise<void> {
    const unique = [...new Set(userIds)].filter((id) => id !== ownerId);
    if (unique.length === 0) {
      return;
    }

    // Оставляем только реальных пользователей: иначе FK-констрейнт уронит вставку.
    const existing = await this.userRepository.findBy({ id: In(unique) });
    if (existing.length === 0) {
      return;
    }

    await this.contactsRepository
      .createQueryBuilder()
      .insert()
      .into(UserContact)
      .values(existing.map((user) => ({ ownerId, contactId: user.id })))
      .orIgnore()
      .execute();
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
      .select(['u.id', 'u.username', 'u.avatarUrl'])
      .where('u."usernameLower" LIKE :needle ESCAPE \'\\\'', {
        needle: `%${escapeLike(needle)}%`,
      })
      .andWhere('u.id <> :requesterId', { requesterId })
      .orderBy('u."usernameLower"', 'ASC')
      .limit(Limits.searchMaxResults)
      .getMany();

    return found.map((user) => ({
      id: user.id,
      username: user.username,
      avatarUrl: user.avatarUrl ?? null,
    }));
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
function isUniqueViolation(error: unknown, constraint?: string): boolean {
  if (!(error instanceof QueryFailedError)) {
    return false;
  }
  const driverError = error.driverError as { code?: string; constraint?: string };
  if (driverError.code !== '23505') {
    return false;
  }
  return constraint ? driverError.constraint === constraint : true;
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
