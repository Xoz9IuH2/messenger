export interface ChannelPost {
  id: string;
  text: string;
  publishedAt: string;
  likes: number;
}

export interface Channel {
  id: string;
  name: string;
  handle: string;
  emoji: string;
  gradient: [string, string];
  subscribers: number;
  description: string;
  posts: ChannelPost[];
}

function hoursAgo(hours: number): string {
  return new Date(Date.now() - hours * 3_600_000).toISOString();
}

export const CHANNELS: Channel[] = [
  {
    id: 'tech',
    name: 'Aurora Tech',
    handle: '@aurora_tech',
    emoji: '🛰️',
    gradient: ['#4f7cff', '#8b5cf6'],
    subscribers: 12400,
    description:
      'Технологический канал корпорации: релизы внутренних сервисов, архитектура и инженерные практики.',
    posts: [
      {
        id: 'tech-1',
        text:
          'Вышла Aurora One — единая оболочка корпоративных сервисов. Внутри: Мессенджер, Барахолка, Крипта, Каналы и Группы. Нижнее меню настраивается под себя: можно скрыть лишнее и поменять порядок.',
        publishedAt: hoursAgo(3),
        likes: 128,
      },
      {
        id: 'tech-2',
        text:
          'Крипто-виджет переехал на живые данные CoinGecko: курсы обновляются автоматически, графики строятся за 1 и 7 дней. При недоступности сети включается офлайн-режим.',
        publishedAt: hoursAgo(27),
        likes: 86,
      },
      {
        id: 'tech-3',
        text:
          'Напоминаем: секреты и токены храним только в переменных окружения. В репозиторий попадает лишь .env.example — без реальных ключей.',
        publishedAt: hoursAgo(51),
        likes: 54,
      },
    ],
  },
  {
    id: 'jobs',
    name: 'Вакансии Aurora',
    handle: '@aurora_jobs',
    emoji: '💼',
    gradient: ['#16a37a', '#0ea5e9'],
    subscribers: 8200,
    description:
      'Открытые позиции и стажировки в подразделениях корпорации. Отклики — через Мессенджер.',
    posts: [
      {
        id: 'jobs-1',
        text:
          'Ищем frontend-разработчика (React, TypeScript) в команду внутреннего портала. Удалённо, 20–40 часов в неделю. В отклике — ссылка на GitHub и пара слов о последнем проекте.',
        publishedAt: hoursAgo(5),
        likes: 41,
      },
      {
        id: 'jobs-2',
        text:
          'Стажировка в DevOps: Linux, Docker, основы CI/CD. Формат — 3 месяца с наставником, возможен перевод в штат.',
        publishedAt: hoursAgo(31),
        likes: 29,
      },
    ],
  },
  {
    id: 'news',
    name: 'Aurora News',
    handle: '@aurora_news',
    emoji: '📰',
    gradient: ['#f2a20c', '#ef4444'],
    subscribers: 25100,
    description: 'Официальные новости корпорации: продукты, релизы, внутренние события.',
    posts: [
      {
        id: 'news-1',
        text:
          'Aurora One доступна всем сотрудникам. Вход — через корпоративный аккаунт, настройки меню синхронизируются между устройствами в рамках профиля.',
        publishedAt: hoursAgo(8),
        likes: 212,
      },
      {
        id: 'news-2',
        text:
          'На этой неделе — внутренний митап по мобильной разработке. Записи и материалы выложим в канале Aurora Tech.',
        publishedAt: hoursAgo(35),
        likes: 97,
      },
    ],
  },
  {
    id: 'design',
    name: 'Дизайн-система',
    handle: '@aurora_design',
    emoji: '🎨',
    gradient: ['#db2777', '#8b5cf6'],
    subscribers: 4700,
    description: 'Компоненты, гайдлайны и обновления дизайн-системы Aurora UI.',
    posts: [
      {
        id: 'design-1',
        text:
          'Обновили палитру: добавили состояния для тёмной темы и акцентные градиенты для карточек приложений. Токены доступны в Figma-библиотеке.',
        publishedAt: hoursAgo(12),
        likes: 73,
      },
      {
        id: 'design-2',
        text:
          'Нижнее меню: рекомендуем не больше 5 иконок и подписи до 10 символов. Иконка настроек всегда остаётся справа.',
        publishedAt: hoursAgo(44),
        likes: 38,
      },
    ],
  },
];

export function formatSubscribers(value: number): string {
  return new Intl.NumberFormat('ru-RU', {
    notation: 'compact',
    maximumFractionDigits: 1,
  }).format(value);
}
