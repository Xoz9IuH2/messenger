import { createContext, useContext, type ReactNode } from 'react';
import {
  useIsDesktop,
  type LayoutPreference,
} from '../hooks/useIsDesktop';

interface LayoutContextValue {
  isDesktop: boolean;
  preference: LayoutPreference;
  setPreference: (p: LayoutPreference) => void;
}

const LayoutContext = createContext<LayoutContextValue | null>(null);

export function LayoutProvider({ children }: { children: ReactNode }) {
  const value = useIsDesktop();
  return (
    <LayoutContext.Provider value={value}>{children}</LayoutContext.Provider>
  );
}

export function useLayout(): LayoutContextValue {
  const ctx = useContext(LayoutContext);
  if (!ctx) throw new Error('useLayout must be used within <LayoutProvider>');
  return ctx;
}