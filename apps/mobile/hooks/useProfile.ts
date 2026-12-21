import { useCallback, useEffect, useState } from 'react';
import { getUser } from '../lib/auth-storage';
import type { User } from '@messenger/shared';

export interface ProfileData {
  id: string;
  username: string;
  /** "@username" с собакой — для красивого отображения */
  displayUsername: string;
  initials: string;
  createdAt: string;
  avatarUrl?: string | null;
}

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

/** Первые 1–2 буквы username как инициалы для аватара. */
function toInitials(username: string): string {
  const parts = username.split(/[\s_.-]+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

export function useProfile() {
  const [data, setData] = useState<ProfileData | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const user = await getUser<User>();
    if (!user) {
      setData(null);
      setLoading(false);
      return;
    }
    setData({
      id: user.id,
      username: user.username,
      displayUsername: `@${user.username}`,
      initials: toInitials(user.username),
      createdAt: user.createdAt,
      avatarUrl: user.avatarUrl ?? null,
    });
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return { data, loading, refresh: load };
}