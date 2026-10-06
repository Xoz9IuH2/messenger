/**
 * Простейший модульный синглтон: хранит ID чата, который сейчас открыт.
 * Нужен, чтобы useGlobalChatEvents не играл звук, если пользователь
 * уже находится в этом чате и видит сообщение.
 */
let activeRoomId: string | null = null;

export function setActiveChat(roomId: string | null): void {
  activeRoomId = roomId;
}

export function getActiveChat(): string | null {
  return activeRoomId;
}