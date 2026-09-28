/**
 * Общие типы, которые используют и бэкенд (apps/api), и фронтенд (apps/web, apps/mobile).
 * Единый источник правды для контрактов API и WebSocket-событий.
 */

export interface User {
  id: string;
  username: string;
  createdAt: string;
}

export interface AuthUser {
  id: string;
  username: string;
}

export interface AuthCredentials {
  username: string;
  password: string;
}

export interface LoginResponse {
  accessToken: string;
  user: User;
}

export type AuthResponse = LoginResponse;

export interface Message {
  id: string;
  roomId: string;
  authorId: string;
  authorUsername: string;
  text: string;
  createdAt: string;
}

export interface MessagePage {
  messages: Message[];
  hasMore: boolean;
}

export const RoomType = {
  General: 'general',
  Private: 'private',
} as const;

export type RoomType = (typeof RoomType)[keyof typeof RoomType];

export interface RoomPeer {
  id: string;
  username: string;
}

export interface RoomLastMessage {
  id: string;
  text: string;
  createdAt: string;
  authorUsername: string;
}

export interface Room {
  id: string;
  type: RoomType;
  name: string | null;
  createdById: string | null;
  createdAt: string;
  peer: RoomPeer | null;
  lastMessage: RoomLastMessage | null;
}

export interface UserPreview {
  id: string;
  username: string;
}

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
}

export const WsEvents = {
  MessageSend: 'message:send',
  MessageNew: 'message:new',
  RoomJoin: 'room:join',
  RoomLeave: 'room:leave',
  Error: 'chat:error',
} as const;

export type WsEvent = (typeof WsEvents)[keyof typeof WsEvents];

export interface WsError {
  code: 'unauthorized' | 'forbidden' | 'invalid';
  message: string;
}

export interface SendMessagePayload {
  roomId: string;
  text: string;
}

export const Limits = {
  usernameMin: 3,
  usernameMax: 32,
  passwordMin: 8,
  passwordMax: 72,
  messageMax: 4000,
  historyDefaultLimit: 50,
  historyMaxLimit: 100,
  searchMinQuery: 2,
  searchMaxResults: 20,
} as const;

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
