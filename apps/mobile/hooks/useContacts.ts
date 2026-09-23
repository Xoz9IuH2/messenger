import { useEffect, useState } from 'react';

export interface Contact {
  id: string;
  initials: string;
  name: string;
  username: string;
  online?: boolean;
  lastSeen?: string; // "в сети" | "была 2 ч назад" | "вчера" ...
  avatarColor?: string;
  section: string; // "А" | "Д" | "Л" | ...
}

const MOCK: Contact[] = [
  {
    id: '1',
    initials: 'АС',
    name: 'Анна Соколова',
    username: '@anna',
    online: true,
    lastSeen: 'в сети',
    section: 'А',
  },
  {
    id: '2',
    initials: 'ДО',
    name: 'Дмитрий Орлов',
    username: '@dorlov',
    online: true,
    lastSeen: 'в сети',
    section: 'Д',
  },
  {
    id: '3',
    initials: 'Л',
    name: 'Лена',
    username: '@lenka',
    lastSeen: 'была 2 ч назад',
    section: 'Л',
  },
  {
    id: '4',
    initials: 'МВ',
    name: 'Максим Ветров',
    username: '@maksv',
    lastSeen: 'была 5 ч назад',
    section: 'М',
  },
  {
    id: '5',
    initials: 'НК',
    name: 'Нина Крылова',
    username: '@nina_k',
    lastSeen: 'вчера',
    section: 'Н',
  },
  {
    id: '6',
    initials: 'ОП',
    name: 'Олег Птицын',
    username: '@olegp',
    online: true,
    lastSeen: 'в сети',
    section: 'О',
  },
];

export function useContacts() {
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // TODO: заменить на fetch('/api/contacts')
    const t = setTimeout(() => {
      setContacts(MOCK);
      setLoading(false);
    }, 200);
    return () => clearTimeout(t);
  }, []);

  const onlineCount = contacts.filter((c) => c.online).length;

  // Группировка по section для SectionList
  const sections = Array.from(new Set(contacts.map((c) => c.section)))
    .sort()
    .map((section) => ({
      title: section,
      data: contacts.filter((c) => c.section === section),
    }));

  return { contacts, sections, loading, onlineCount };
}