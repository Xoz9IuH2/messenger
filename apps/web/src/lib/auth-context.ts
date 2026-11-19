import { createContext, useContext } from 'react';
import type { User } from '@messenger/shared';

export interface AuthContextValue {
  user: User;
  token: string;
  logout: () => void;
}

export const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  if (!value) {
    throw new Error('useAuth must be used inside AuthContext');
  }
  return value;
}
