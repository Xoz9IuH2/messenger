/**
 * Пользователи: поиск и мои контакты.
 * Пока на сервере есть GET /users?q= и GET /rooms с peer/lastMessage.
 * Полноценный хук напишем в следующем коммите.
 */
export function useUsers() {
  return {
    unavailable: true,
    message: 'Раздел «Пользователи» в разработке.',
  };
}