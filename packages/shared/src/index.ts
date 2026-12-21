/**
 * Общие типы, которые используют и бэкенд (apps/api), и фронтенд (apps/web, apps/mobile).
 * Единый источник правды для контрактов API и WebSocket-событий.
 */

// Нормализация телефона, соль и версия протокола хэширования контактов.
export * from './phone.js';

// Общие чистые помощники для фронтенда (web + mobile).
export * from './format.js';
export * from './chat.js';
export * from './stickers.js';

// --- Пользователь ---
/**
 * Свой профиль (GET /users/me).
 * phoneHash отдаётся как признак «номер задан» — сам номер на сервере не хранится.
 */
export interface UserProfile {
  id: string;
  username: string;
  email: string | null;
  phoneHash: string | null;
  /** Относительный URL аватара (`/uploads/...`) или null. */
  avatarUrl: string | null;
}

export interface User {
  id: string;
  username: string;
  createdAt: string; // ISO-строка
  avatarUrl?: string | null;
}

/** То же самое, но в том виде, в котором сервер кладёт автора в токен и в `request.user`. */
export interface AuthUser {
  id: string;
  username: string;
}

export interface AuthCredentials {
  username: string;
  password: string;
}

/**
 * Регистрация: имя пользователя, пароль и обязательный email.
 * Почта нужна для восстановления доступа, поэтому её требуем наравне с именем.
 */
export interface RegisterRequest extends AuthCredentials {
  email: string;
}

// --- Сообщение ---

/**
 * Снимок сообщения, на которое отвечают. Хранится вместе с ответом, поэтому
 * цитата видна, даже если исходное сообщение позже отредактировали или удалили.
 */
export interface MessageReplyPreview {
  id: string;
  /** Username автора исходного сообщения на момент ответа. */
  authorUsername: string;
  /** Текст исходного сообщения на момент ответа (обрезан до replyPreviewMax). */
  text: string;
  /** Медиа-подсказка для превью цитаты: тип вложения исходного сообщения. */
  attachmentKind?: AttachmentKind | null;
  attachmentMime?: string | null;
  attachmentName?: string | null;
  /** id стикера исходного сообщения, если цитируется стикер. */
  stickerId?: string | null;
}

/**
 * Допустимые реакции. Ограничиваем фиксированным набором, чтобы не хранить
 * в БД произвольные строки и держать одинаковую панель на всех клиентах.
 */
export const ReactionEmoji = ['👍', '❤️', '😂', '🎉', '🔥', '😮', '😢', '👎'] as const;

export type ReactionEmoji = (typeof ReactionEmoji)[number];

/**
 * Реакция на сообщение: эмодзи и список тех, кто его поставил. Храним именно
 * id, а «моя это реакция или нет» каждый клиент считает сам — иначе одно и то
 * же сообщение нельзя разослать всем в комнате.
 */
export interface MessageReaction {
  emoji: string;
  userIds: string[];
}

/**
 * Назначение вложения. `file` — обычный файл (фото, видео, музыка, документ),
 * `voice` — запись голосового сообщения: рендерится отдельным плеером.
 */
export const AttachmentKind = {
  File: 'file',
  Voice: 'voice',
} as const;

export type AttachmentKind = (typeof AttachmentKind)[keyof typeof AttachmentKind];

/**
 * Вложение сообщения. Файл лежит на диске рядом с API, а в БД храним только
 * метаданные и URL. `width`/`height` заполняются для картинок и видео, чтобы до
 * загрузки файла резервировать место и не дёргать вёрстку.
 */
export interface Attachment {
  id: string;
  /** Относительный URL файла, например `/uploads/<id>.png`. */
  url: string;
  /** Исходное имя файла — для скачивания. */
  name: string;
  size: number;
  mime: string;
  width: number | null;
  height: number | null;
  /** Обычный файл или голосовое сообщение. */
  kind: AttachmentKind;
  /** Длительность аудио/голосового в миллисекундах, если известна. */
  durationMs: number | null;
}

/** Снимок источника при пересылке: видно, от кого пришло сообщение. */
export interface MessageForwardPreview {
  id: string;
  authorUsername: string;
}

export interface Message {
  id: string;
  roomId: string;
  authorId: string;
  /** Username автора в том виде, как он его ввёл при регистрации. */
  authorUsername: string;
  text: string;
  createdAt: string; // ISO-строка
  /** ISO-строка, если сообщение редактировали; иначе null. */
  editedAt: string | null;
  /** Ответ на другое сообщение (снимок) или null, если это не ответ. */
  replyTo: MessageReplyPreview | null;
  /** Реакции на сообщение (пустой массив, если их нет). */
  reactions: MessageReaction[];
  /** Вложение или null. */
  attachment: Attachment | null;
  /** id стикера из общего набора `STICKERS` или null, если это не стикер. */
  stickerId: string | null;
  /** Переслано от кого-то — снимок источника или null. */
  forwardedFrom: MessageForwardPreview | null;
  /** Доставлено получателю (ISO) или null. */
  deliveredAt: string | null;
  /** Прочитано получателем (ISO) или null. */
  readAt: string | null;
}

// --- Комната / чат ---

/**
 * `general` — общая комната, `private` — личка (диалог один на один),
 * `group` — групповой чат (название + произвольный набор участников).
 */
export const RoomType = {
  General: 'general',
  Private: 'private',
  Group: 'group',
} as const;

export type RoomType = (typeof RoomType)[keyof typeof RoomType];

export const MemberRole = {
  Owner: 'owner',
  Member: 'member',
} as const;

export type MemberRole = (typeof MemberRole)[keyof typeof MemberRole];

export interface RoomMember {
  roomId: string;
  userId: string;
  username: string;
  role: MemberRole;
  joinedAt: string;
  avatarUrl?: string | null;
  /** Отключены ли уведомления чата у этого участника. */
  muted?: boolean;
}

/** Собеседник по личке. У общей комнаты собеседника нет — там null. */
export interface RoomPeer {
  id: string;
  username: string;
  avatarUrl?: string | null;
}

/**
 * Последнее сообщение чата — урезанное, для списка чатов.
 * Полная версия сообщения — это Message.
 */
export interface RoomLastMessage {
  id: string;
  text: string;
  createdAt: string; // ISO-строка
  authorUsername: string;
  /** Метаданные для превью, когда текста нет (вложение или стикер). */
  attachmentKind?: AttachmentKind | null;
  attachmentMime?: string | null;
  attachmentName?: string | null;
  stickerId?: string | null;
}

/**
 * Чат так, как его видит клиент в списке чатов.
 * Порядок: сначала чаты с более новым последним сообщением,
 * чаты без сообщений — внизу, от новых к старым.
 */
export interface Room {
  id: string;
  type: RoomType;
  /** У `general` — название комнаты, у лички — null. */
  name: string | null;
  createdById: string | null;
  createdAt: string;
  /** Для `private` — второй участник, для `general` — null. */
  peer: RoomPeer | null;
  /** Последнее видимое сообщение или null, если чат пустой. */
  lastMessage: RoomLastMessage | null;
  /** Сколько сообщений в чате я ещё не прочитал (без учёта своих). */
  unreadCount: number;
  /** Закреплён ли чат текущим пользователем. */
  pinned?: boolean;
  /** Отключены ли уведомления. */
  muted?: boolean;
}

/** Публичные данные пользователя — без пароля и без даты регистрации. */
export interface UserPreview {
  id: string;
  username: string;
  avatarUrl?: string | null;
}

// --- Контакты аккаунта (синхронизация между устройствами) ---

/**
 * Тело `POST /contacts`: id пользователей, найденных по телефонной книге на
 * телефоне. Сервер сохраняет их за аккаунтом, чтобы те же контакты были видны
 * в веб-версии и на других устройствах (`GET /contacts`).
 */
export interface ContactsSyncPayload {
  userIds: string[];
}

// --- WebSocket-события (имена каналов) ---
export const WsEvents = {
  MessageSend: 'message:send',
  MessageNew: 'message:new',
  /** Сообщение отредактировали. Payload — Message. */
  MessageUpdated: 'message:updated',
  RoomJoin: 'room:join',
  RoomLeave: 'room:leave',
  RoomDeleted: 'room:deleted',
  /** Чат появился или изменился (добавили участника, переименовали). Payload — RoomUpdatedPayload. */
  RoomUpdated: 'room:updated',
  /** Онлайн/офлайн участника чата. Payload — ChatPresencePayload. */
  Presence: 'presence:update',
  /** Пользователь печатает в чате. Payload — TypingPayload. */
  Typing: 'typing:update',
  /** Статусы сообщений изменились. Payload — MessageStatusPayload. */
  MessageStatus: 'message:status',
  /** Сообщение удалено у всех. Payload — MessageDeletedPayload. */
  MessageDeleted: 'message:deleted',
  /** Сервер шлёт клиенту, если он попытался сделать что-то недозволенное. */
  Error: 'chat:error',
} as const;

export type WsEvent = (typeof WsEvents)[keyof typeof WsEvents];

/** Тело сообщения об ошибке, которое приходит по WsEvents.Error. */
export interface WsError {
  code: 'unauthorized' | 'forbidden' | 'invalid';
  message: string;
}

// --- Payload для отправки сообщения (клиент -> сервер) ---
export interface SendMessagePayload {
  roomId: string;
  text: string;
  /** id сообщения, на которое отвечаем (необязательно). */
  replyToId?: string;
  /** id ранее загруженного вложения (необязательно). */
  attachmentId?: string;
  /** id стикера из общего набора (необязательно). */
  stickerId?: string;
}

/** Тело `POST /rooms/:roomId/messages/:id/reactions`: поставить реакцию. */
export interface ReactionRequest {
  emoji: string;
}

/** Тело `POST /rooms/:roomId/messages/:id/forward`: переслать в другой чат. */
export interface ForwardMessageRequest {
  toRoomId: string;
  /** Подпись к пересылаемому сообщению (если задана — заменяет исходный текст). */
  caption?: string;
}

/** Payload WsEvents.MessageDeleted: сообщение удалено у всех участников. */
export interface MessageDeletedPayload {
  roomId: string;
  messageId: string;
}

/** Тело `PATCH /users/me/avatar`: относительный URL загруженного аватара или null. */
export interface SetAvatarRequest {
  avatarUrl: string | null;
}

/** Тело `PATCH /rooms/:roomId/messages/:id`: изменить текст своего сообщения. */
export interface EditMessageRequest {
  text: string;
}

export interface RoomDeletedPayload {
  roomId: string;
}

/**
 * Сигнал «список чатов изменился»: тебя добавили в чат, чат переименовали.
 * Приходит в личную сокет-комнату пользователя, поэтому его клиент может
 * перечитать `/rooms` и войти в новую комнату.
 */
export interface RoomUpdatedPayload {
  roomId: string;
}

/** Тело `POST /rooms/group`: создать групповой чат. */
export interface CreateGroupRoomRequest {
  name: string;
  /** Username людей, которых сразу кладём в группу. */
  memberUsernames: string[];
}

/** Тело `PATCH /rooms/:id`: переименовать группу (только владелец). */
export interface RenameRoomRequest {
  name: string;
}

// --- Присутствие (presence) ---

export const PresenceStatus = {
  Online: 'online',
  Offline: 'offline',
} as const;

export type PresenceStatus = (typeof PresenceStatus)[keyof typeof PresenceStatus];

/**
 * Присутствие пользователя в конкретном чате.
 *
 * Событие приходит по WsEvents.Presence (`presence:update`) только тем, кто
 * сейчас сидит в сокет-комнате. `changedAt` — момент смены статуса:
 * для online это время первого подключения, для offline — время последнего
 * отключения после grace-периода.
 */
export interface ChatPresencePayload {
  roomId: string;
  userId: string;
  username: string;
  status: PresenceStatus;
  /** ISO-строка. */
  changedAt: string;
}

/** Индикатор набора текста. Шлётся только участникам комнаты. */
export interface TypingPayload {
  roomId: string;
  userId: string;
  username: string;
  isTyping: boolean;
}

/** Обновление статусов сообщений (доставлено/прочитано). */
export interface MessageStatusPayload {
  roomId: string;
  messageIds: string[];
  deliveredAt?: string | null;
  readAt?: string | null;
}

/** Настройки чата для текущего пользователя. */
export interface RoomSettingsRequest {
  pinned?: boolean;
  muted?: boolean;
}

// --- Ошибки API ---
export interface ApiErrorBody {
  statusCode: number;
  message: string | string[];
  error?: string;
}

// --- Общие ограничения (одни и те же для бэка и фронта) ---
export const Limits = {
  usernameMin: 3,
  usernameMax: 32,
  passwordMin: 8,
  /** Больше 72 байт bcrypt не берёт — всё после молча обрежется. */
  passwordMax: 72,
  messageMax: 4000,
  historyDefaultLimit: 50,
  historyMaxLimit: 100,
  /** Поиск людей: меньше двух символов искать бессмысленно. */
  searchMinQuery: 2,
  searchMaxResults: 20,
  /** Импорт контактов: не больше 1000 хэшей за один запрос. */
  contactsMaxHashes: 1000,
  /** Синхронизация контактов аккаунта: не больше 1000 id за раз. */
  contactsSyncMax: 1000,
  /** Email: максимум по RFC — 64 символа локальной части + домен. */
  emailMax: 254,
  /** Вход по QR: сколько секунд действует код. */
  qrLoginTtlSeconds: 120,
  /** Название группы. */
  groupNameMin: 1,
  groupNameMax: 64,
  /** Вместе с владельцем — не больше стольки человек в одной группе. */
  groupMaxMembers: 100,
  /** За один запрос создания группы можно позвать не больше стольки человек. */
  groupInitialMembersMax: 99,
  /** Сколько символов исходного сообщения показываем в цитате ответа. */
  replyPreviewMax: 160,
  /** Поиск по сообщениям: минимум символов в запросе. */
  searchMessagesMin: 2,
  /** Поиск по сообщениям: максимум символов в запросе. */
  searchMessagesMaxLength: 100,
  /** Сколько результатов поиска отдаём по умолчанию. */
  searchMessagesLimit: 30,
  /** Верхняя граница `limit` в поиске сообщений. */
  searchMessagesMaxLimit: 100,
  /** Сколько разных эмодзи максимум можно поставить на одно сообщение. */
  reactionsPerMessage: 20,
  /** Максимальный размер вложения в байтах (25 МБ). */
  attachmentMaxBytes: 25 * 1024 * 1024,
  /** Максимальная длительность голосового сообщения (5 минут). */
  voiceMaxDurationMs: 5 * 60 * 1000,
  /** Максимальная длительность любого аудио-вложения (1 час). */
  attachmentDurationMaxMs: 60 * 60 * 1000,
} as const;

// --- Восстановление доступа по email ---

/** Тело запроса на отправку письма со ссылкой для сброса пароля. */
export interface ForgotPasswordRequest {
  email: string;
}

/** Тело запроса на смену пароля по токену из письма. */
export interface ResetPasswordRequest {
  token: string;
  password: string;
}

/** Привязка/смена email текущего пользователя (только под JWT). */
export interface SetEmailRequest {
  email: string;
}

// --- Вход по QR-коду (связка «телефон → веб») ---

/** Статус запроса на вход по QR. */
export const QrLoginStatus = {
  Pending: 'pending',
  Confirmed: 'confirmed',
  Expired: 'expired',
} as const;

export type QrLoginStatus = (typeof QrLoginStatus)[keyof typeof QrLoginStatus];

/** Схема deep-link, которую рисуем в QR и читаем сканером телефона. */
export const QR_LOGIN_DEEP_LINK_PREFIX = 'messenger://qr-login?code=';

/** POST /auth/qr/create — браузер создаёт запрос. `secret` остаётся у браузера. */
export interface QrLoginStartResponse {
  code: string;
  secret: string;
  /** ISO-строка: когда QR перестанет действовать. */
  expiresAt: string;
}

/** GET /auth/qr/status?code=&secret= — ответ браузеру при опросе. */
export type QrLoginStatusResponse =
  | { status: 'pending' }
  | { status: 'expired' }
  | { status: 'confirmed'; accessToken: string; user: User };

/** POST /auth/qr/approve { code } — телефон (под JWT) подтверждает вход. */
export interface QrLoginApproveRequest {
  code: string;
}

// --- Ответы API ---
export interface LoginResponse {
  accessToken: string;
  user: User;
}

export type AuthResponse = LoginResponse;

export interface MessagePage {
  /** Сообщения по возрастанию времени (старые -> новые). */
  messages: Message[];
  /** Есть ли ещё более старые сообщения на сервере. */
  hasMore: boolean;
}

// --- Крипта (веб CryptoPage + API crypto-модуль) ---
export interface CryptoCoin {
  id: string;
  symbol: string;
  name: string;
  image: string;
  currentPrice: number;
  priceChangePercentage24h: number;
  marketCap: number;
  marketCapRank: number;
}

export interface CryptoMarketsResponse {
  coins: CryptoCoin[];
  updatedAt: string;
}
