import { useEffect, useState } from 'react';

export interface ProfileData {
  initials: string;
  name: string;
  username: string;
  bio: string;
  walletBalanceUsd: number;
  walletAssetsCount: number;
  favoritesCount: number;
}

const MOCK: ProfileData = {
  initials: 'КВ',
  name: 'Кирилл Ветров',
  username: '@kirill',
  bio: 'Продуктовый дизайнер. Люблю кофе и ончейн.',
  walletBalanceUsd: 27072.8,
  walletAssetsCount: 4,
  favoritesCount: 12,
};

export type AvatarTheme = 'amethyst' | 'lavender' | 'night' | 'sky';

export const AVATAR_THEMES: {
  id: AvatarTheme;
  label: string;
  color: string;
}[] = [
  { id: 'amethyst', label: 'Аметист', color: '#7c3aed' },
  { id: 'lavender', label: 'Лаванда', color: '#a78bfa' },
  { id: 'night', label: 'Ночь', color: '#3b2a6b' },
  { id: 'sky', label: 'Сияние', color: '#c4b5fd' },
];

export function useProfile() {
  const [data, setData] = useState<ProfileData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // TODO: заменить на fetch('/api/me')
    const t = setTimeout(() => {
      setData(MOCK);
      setLoading(false);
    }, 200);
    return () => clearTimeout(t);
  }, []);

  return { data, loading };
}