export type AppId = 'messenger' | 'market' | 'crypto' | 'channels' | 'groups';

export type IconName =
  | 'chat'
  | 'tag'
  | 'chart'
  | 'channels'
  | 'groups'
  | 'settings'
  | 'search'
  | 'heart'
  | 'arrow-left'
  | 'external'
  | 'refresh'
  | 'plus'
  | 'send'
  | 'check'
  | 'close'
  | 'chevron-up'
  | 'chevron-down';

export interface CorporateApp {
  id: AppId;
  name: string;
  short: string;
  description: string;
  color: string;
  icon: IconName;
  kind: 'native' | 'iframe';
  url?: string;
}

const MESSENGER_URL =
  (import.meta.env.VITE_MESSENGER_URL as string | undefined) ??
  'http://127.0.0.1:5173';

export const APPS: CorporateApp[] = [
  {
    id: 'messenger',
    name: 'Мессенджер',
    short: 'Чаты',
    description: 'Aurora Messenger: чаты, группы, вложения и звонки',
    color: '#4f7cff',
    icon: 'chat',
    kind: 'iframe',
    url: MESSENGER_URL,
  },
  {
    id: 'market',
    name: 'Барахолка',
    short: 'Объявления',
    description: 'Площадка объявлений: покупка и продажа внутри корпорации',
    color: '#16a37a',
    icon: 'tag',
    kind: 'native',
  },
  {
    id: 'crypto',
    name: 'Крипта',
    short: 'Курсы',
    description: 'Курсы криптовалют и графики изменения цены',
    color: '#f2a20c',
    icon: 'chart',
    kind: 'native',
  },
  {
    id: 'channels',
    name: 'Каналы',
    short: 'Каналы',
    description: 'Новости и обновления подразделений корпорации',
    color: '#e0457b',
    icon: 'channels',
    kind: 'native',
  },
  {
    id: 'groups',
    name: 'Группы',
    short: 'Группы',
    description: 'Профессиональные сообщества и клубы корпорации',
    color: '#0ea5e9',
    icon: 'groups',
    kind: 'native',
  },
];

export const DEFAULT_ORDER: AppId[] = APPS.map((app) => app.id);

export function getApp(id: AppId): CorporateApp {
  return APPS.find((app) => app.id === id) ?? APPS[0];
}
