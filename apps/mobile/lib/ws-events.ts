// Локальная копия типов и событий из @messenger/shared.
// Это временное решение, пока Metro не настроен на работу с монорепой.
// Когда настроим metro.config.js — удалим этот файл и вернём импорт из shared.

export interface User {
  id: string;
  username: string;
  createdAt: string;
}

export interface Message {
  id: string;
  roomId: string;
  authorId: string;
  text: string;
  createdAt: string;
}

export interface Room {
  id: string;
  name: string;
  createdAt: string;
}

export const WsEvents = {
  MessageSend: 'message:send',
  MessageNew: 'message:new',
  RoomJoin: 'room:join',
  RoomLeave: 'room:leave',
} as const;

export type WsEvent = (typeof WsEvents)[keyof typeof WsEvents];

export interface SendMessagePayload {
  roomId: string;
  text: string;
}