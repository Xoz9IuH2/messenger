export interface GroupMessage {
  id: string;
  author: string;
  text: string;
  sentAt: string;
}

export interface Group {
  id: string;
  name: string;
  emoji: string;
  gradient: [string, string];
  members: number;
  description: string;
  topics: string[];
  messages: GroupMessage[];
}

function minutesAgo(minutes: number): string {
  return new Date(Date.now() - minutes * 60_000).toISOString();
}

export const GROUPS: Group[] = [
  {
    id: 'frontend',
    name: 'Frontend Guild',
    emoji: '⚛️',
    gradient: ['#4f7cff', '#06b6d4'],
    members: 128,
    description:
      'Сообщество фронтендеров корпорации: React, TypeScript, Vite, доступность и производительность интерфейсов.',
    topics: ['React', 'TypeScript', 'Vite', 'A11y'],
    messages: [
      {
        id: 'fe-1',
        author: 'Мария К.',
        text: 'Кто уже посмотрел Aurora One? Нижнее меню реально удобно настраивается, как в VK.',
        sentAt: minutesAgo(42),
      },
      {
        id: 'fe-2',
        author: 'Илья Р.',
        text: 'Да, понравилось, что скрытые приложения не ломают раскладку. Ещё бы drag&drop порядка добавить.',
        sentAt: minutesAgo(35),
      },
      {
        id: 'fe-3',
        author: 'Назар Б.',
        text: 'Стрелки ↑/↓ уже есть, drag&drop — в следующей итерации. Пишите идеи в этот тред.',
        sentAt: minutesAgo(18),
      },
    ],
  },
  {
    id: 'devops',
    name: 'DevOps Club',
    emoji: '🛠️',
    gradient: ['#0ea5e9', '#22c55e'],
    members: 96,
    description:
      'CI/CD, контейнеры, мониторинг и надёжность. Делимся пайплайнами и разбираем инциденты.',
    topics: ['CI/CD', 'Docker', 'K8s', 'Monitoring'],
    messages: [
      {
        id: 'devops-1',
        author: 'Артём Ж.',
        text: 'В CI добавили шаг smoke-проверки после миграций — стало заметно спокойнее на релизах.',
        sentAt: minutesAgo(120),
      },
      {
        id: 'devops-2',
        author: 'Олег С.',
        text: 'Скиньте, пожалуйста, пример кэширования pnpm в GitHub Actions.',
        sentAt: minutesAgo(95),
      },
    ],
  },
  {
    id: 'books',
    name: 'Книжный клуб',
    emoji: '📚',
    gradient: ['#b45309', '#f59e0b'],
    members: 54,
    description: 'Читаем и обсуждаем книги по инженерии, продукту и управлению. Одна книга — один месяц.',
    topics: ['Нон-фикшн', 'Инженерия', 'Продукт'],
    messages: [
      {
        id: 'books-1',
        author: 'Полина А.',
        text: 'В этом месяце читаем «Чистый код». Кто с нами — отмечайтесь реакцией.',
        sentAt: minutesAgo(300),
      },
      {
        id: 'books-2',
        author: 'Роман В.',
        text: 'Предлагаю на следующий месяц «Проектирование систем» — как раз про архитектуру.',
        sentAt: minutesAgo(240),
      },
    ],
  },
  {
    id: 'sport',
    name: 'Спорт и здоровье',
    emoji: '🏃',
    gradient: ['#16a37a', '#84cc16'],
    members: 210,
    description:
      'Утренние пробежки, зал, шахматы и всё, что помогает держать форму и ясную голову.',
    topics: ['Бег', 'Зал', 'Шахматы'],
    messages: [
      {
        id: 'sport-1',
        author: 'Кирилл Т.',
        text: 'Завтра в 8:00 собираемся на пробежку в парке. Дистанция 5 км, темп спокойный.',
        sentAt: minutesAgo(80),
      },
    ],
  },
];

export function formatMembers(value: number): string {
  return new Intl.NumberFormat('ru-RU').format(value);
}
