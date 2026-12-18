export type MarketCategory =
  | 'electronics'
  | 'transport'
  | 'home'
  | 'work'
  | 'services'
  | 'clothes';

export interface MarketItem {
  id: string;
  title: string;
  price: number;
  category: MarketCategory;
  location: string;
  publishedAt: string;
  condition: 'Новое' | 'Б/у';
  emoji: string;
  gradient: [string, string];
  description: string;
  seller: string;
  phone: string;
}

export const MARKET_CATEGORIES: Array<{
  id: MarketCategory | 'all';
  label: string;
}> = [
  { id: 'all', label: 'Все' },
  { id: 'electronics', label: 'Электроника' },
  { id: 'transport', label: 'Транспорт' },
  { id: 'home', label: 'Для дома' },
  { id: 'work', label: 'Работа' },
  { id: 'services', label: 'Услуги' },
  { id: 'clothes', label: 'Одежда' },
];

function daysAgo(days: number): string {
  const date = new Date();
  date.setDate(date.getDate() - days);
  return date.toISOString();
}

export const MARKET_ITEMS: MarketItem[] = [
  {
    id: 'm1',
    title: 'Ноутбук Acer Nitro V 17, RTX 5050',
    price: 89000,
    category: 'electronics',
    location: 'Москва, ЦАО',
    publishedAt: daysAgo(0),
    condition: 'Б/у',
    emoji: '💻',
    gradient: ['#4f7cff', '#8b5cf6'],
    description:
      'Игровой ноутбук в отличном состоянии. Ryzen 5, 16 ГБ ОЗУ, RTX 5050, SSD 512 ГБ. Использовался для разработки и тестов, без выездов. Комплект: блок питания, коробка.',
    seller: 'Назар Б.',
    phone: '+7 (900) 123-45-67',
  },
  {
    id: 'm2',
    title: 'iPhone 14 Pro 256 ГБ, Deep Purple',
    price: 62500,
    category: 'electronics',
    location: 'Москва, Хамовники',
    publishedAt: daysAgo(1),
    condition: 'Б/у',
    emoji: '📱',
    gradient: ['#7c3aed', '#db2777'],
    description:
      'Аккумулятор 91%, все функции работают, Face ID в порядке. Небольшой след на рамке снизу. В комплекте чехол и кабель.',
    seller: 'Мария К.',
    phone: '+7 (900) 555-12-34',
  },
  {
    id: 'm3',
    title: 'Механическая клавиатура Keychron K8',
    price: 7400,
    category: 'electronics',
    location: 'Москва, Сокол',
    publishedAt: daysAgo(2),
    condition: 'Б/у',
    emoji: '⌨️',
    gradient: ['#0ea5e9', '#22c55e'],
    description:
      'Беспроводная механика, переключатели Gateron Brown, подсветка. Отличный вариант для работы и учёбы.',
    seller: 'Илья Р.',
    phone: '+7 (900) 777-33-21',
  },
  {
    id: 'm4',
    title: 'Монитор Dell 27" 2K, 165 Гц',
    price: 23900,
    category: 'electronics',
    location: 'Москва, Юго-Запад',
    publishedAt: daysAgo(3),
    condition: 'Б/у',
    emoji: '🖥️',
    gradient: ['#111827', '#4b5563'],
    description:
      'IPS-матрица, 2560×1440, 165 Гц, регулировка высоты. Без битых пикселей. Продаю из-за переезда.',
    seller: 'Дмитрий Л.',
    phone: '+7 (900) 222-88-11',
  },
  {
    id: 'm5',
    title: 'Kia Rio 2019, 1.6 АКПП',
    price: 1130000,
    category: 'transport',
    location: 'Москва, ЮАО',
    publishedAt: daysAgo(1),
    condition: 'Б/у',
    emoji: '🚗',
    gradient: ['#2563eb', '#1e293b'],
    description:
      'Пробег 78 000 км, один владелец, обслуживание у официального дилера. Зимняя резина в комплекте.',
    seller: 'Алексей П.',
    phone: '+7 (900) 444-19-05',
  },
  {
    id: 'm6',
    title: 'Электросамокат Ninebot Max G30',
    price: 34500,
    category: 'transport',
    location: 'Москва, Басманный',
    publishedAt: daysAgo(4),
    condition: 'Б/у',
    emoji: '🛴',
    gradient: ['#059669', '#84cc16'],
    description:
      'Пробег 640 км, аккумулятор держит заявленные 65 км. Есть небольшие царапины на деке.',
    seller: 'Олег С.',
    phone: '+7 (900) 333-77-44',
  },
  {
    id: 'm7',
    title: 'Стол письменный 140×70, дуб',
    price: 6900,
    category: 'home',
    location: 'Москва, Митино',
    publishedAt: daysAgo(2),
    condition: 'Б/у',
    emoji: '🪑',
    gradient: ['#b45309', '#78350f'],
    description:
      'Устойчивый стол из ЛДСП, без сколов. Разбирается для перевозки. Самовывоз.',
    seller: 'Екатерина М.',
    phone: '+7 (900) 111-22-33',
  },
  {
    id: 'm8',
    title: 'Кресло офисное с поддержкой поясницы',
    price: 11200,
    category: 'home',
    location: 'Москва, Тверской',
    publishedAt: daysAgo(5),
    condition: 'Б/у',
    emoji: '💺',
    gradient: ['#374151', '#6b7280'],
    description:
      'Сетчатая спинка, регулировка высоты и подлокотников. Использовалось дома, состояние хорошее.',
    seller: 'Роман В.',
    phone: '+7 (900) 909-10-20',
  },
  {
    id: 'm9',
    title: 'Ищу frontend-разработчика (React, TS)',
    price: 0,
    category: 'work',
    location: 'Москва, удалённо',
    publishedAt: daysAgo(0),
    condition: 'Новое',
    emoji: '💼',
    gradient: ['#4f46e5', '#06b6d4'],
    description:
      'Проект внутреннего портала корпорации. React 18, TypeScript, Vite. Занятость 20 часов в неделю, оплата по итогам интервью.',
    seller: 'Aurora HR',
    phone: '+7 (495) 000-00-01',
  },
  {
    id: 'm10',
    title: 'Репетитор по математике, ЕГЭ',
    price: 1500,
    category: 'services',
    location: 'Москва / онлайн',
    publishedAt: daysAgo(3),
    condition: 'Новое',
    emoji: '📐',
    gradient: ['#0f766e', '#14b8a6'],
    description:
      'Подготовка к профильному ЕГЭ, средний балл учеников — 84. Первое занятие бесплатно.',
    seller: 'Сергей Н.',
    phone: '+7 (900) 606-06-06',
  },
  {
    id: 'm11',
    title: 'Сборка и настройка ПК под ключ',
    price: 4500,
    category: 'services',
    location: 'Москва',
    publishedAt: daysAgo(6),
    condition: 'Новое',
    emoji: '🛠️',
    gradient: ['#ea580c', '#f59e0b'],
    description:
      'Подбор комплектующих, сборка, установка ОС и драйверов, стресс-тесты. Выезд по Москве.',
    seller: 'Артём Ж.',
    phone: '+7 (900) 808-08-08',
  },
  {
    id: 'm12',
    title: 'Куртка зимняя The North Face, M',
    price: 9800,
    category: 'clothes',
    location: 'Москва, Арбат',
    publishedAt: daysAgo(4),
    condition: 'Б/у',
    emoji: '🧥',
    gradient: ['#1f2937', '#0f172a'],
    description:
      'Тёплая куртка на -25, носилась один сезон. Без дефектов, размер M.',
    seller: 'Полина А.',
    phone: '+7 (900) 505-05-05',
  },
  {
    id: 'm13',
    title: 'Кроссовки Nike Air Zoom, 42',
    price: 5600,
    category: 'clothes',
    location: 'Москва, Сокольники',
    publishedAt: daysAgo(7),
    condition: 'Б/у',
    emoji: '👟',
    gradient: ['#dc2626', '#f97316'],
    description:
      'Беговые кроссовки, пробег около 80 км. Подошва в хорошем состоянии.',
    seller: 'Кирилл Т.',
    phone: '+7 (900) 707-07-07',
  },
  {
    id: 'm14',
    title: 'PlayStation 5 Slim + 2 геймпада',
    price: 54000,
    category: 'electronics',
    location: 'Москва, Кузьминки',
    publishedAt: daysAgo(1),
    condition: 'Б/у',
    emoji: '🎮',
    gradient: ['#1d4ed8', '#0ea5e9'],
    description:
      'Дисковая версия, 1 ТБ. Два геймпада DualSense, игры в подарок. Полный комплект.',
    seller: 'Максим Ю.',
    phone: '+7 (900) 404-04-04',
  },
];
