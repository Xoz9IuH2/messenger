import { createContext, useContext, type ReactNode } from 'react';
import { useChats as useChatsBase } from '../hooks/useChats';

type ChatsContextValue = ReturnType<typeof useChatsBase>;

const ChatsContext = createContext<ChatsContextValue | null>(null);

export function ChatsProvider({ children }: { children: ReactNode }) {
  const value = useChatsBase();
  return (
    <ChatsContext.Provider value={value}>{children}</ChatsContext.Provider>
  );
}

export function useChats() {
  const ctx = useContext(ChatsContext);
  if (!ctx) throw new Error('useChats must be used within <ChatsProvider>');
  return ctx;
}