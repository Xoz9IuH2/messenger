export interface Contact {
  id: string;
  initials: string;
  name: string;
  username: string;
  online?: boolean;
  lastSeen?: string;
  avatarColor?: string;
  section: string;
}

/**
 * Контактов пока нет: на сервере нет GET /users?q=.
 * Пока страница недоступна, возвращаем пустой список и сообщение.
 * Когда Назар добавит поиск — вернём настоящие данные.
 */
export function useContacts() {
  return {
    contacts: [] as Contact[],
    sections: [] as { title: string; data: Contact[] }[],
    loading: false,
    onlineCount: 0,
    unavailable: true,
    message: 'Контакты пока недоступны: на сервере ещё нет поиска пользователей.',
  };
}