import { createContext, useContext } from 'react';
import type { User } from '@messenger/shared';

export interface AuthContextValue {
  user: User;
  token: string;
  logout: () => void;
  /** Локально обновить данные пользователя (например, после смены аватара). */
  updateUser: (patch: Partial<User>) => void;
}

export const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  if (!value) {
    throw new Error('useAuth must be used inside AuthContext');
  }
  return value;
}
