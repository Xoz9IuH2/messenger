/**
 * Общие типы, которые используют и бэкенд (apps/api), и фронтенд (apps/web, apps/mobile).
 * Единый источник правды для контрактов API и WebSocket-событий.
 */

// --- Пользователь ---
export interface User {
  id: string;
  username: string;
  createdAt: string; // ISO-строка
}

export interface AuthCredentials {
  username: string;
  password: string;
}

export interface AuthResponse {
  accessToken: string;
  user: User;
}

// --- Сообщение ---
export interface Message {
  id: string;
  roomId: string;
  authorId: string;
  authorUsername?: string;
  text: string;
  createdAt: string; // ISO-строка
}

// --- Комната / чат ---
export interface Room {
  id: string;
  name: string;
  createdAt: string;
}

// --- WebSocket-события (имена каналов) ---
export const WsEvents = {
  MessageSend: 'message:send',
  MessageNew: 'message:new',
  RoomJoin: 'room:join',
  RoomLeave: 'room:leave',
} as const;

export type WsEvent = (typeof WsEvents)[keyof typeof WsEvents];

// --- Payload для отправки сообщения (клиент -> сервер) ---
export interface SendMessagePayload {
  roomId: string;
  text: string;
}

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
