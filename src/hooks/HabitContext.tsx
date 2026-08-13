import { createContext, useContext, ReactNode } from 'react';
import { HabitContextType } from './types';
import { useLocalHabits } from './useLocalHabits';
import { useCachedCloudHabits } from './useCachedCloudHabits';
import { useConvexAuth } from 'convex/react';
import { useHybridDataMode } from './useHybridDataMode';

export const HabitContext = createContext<HabitContextType | null>(null);

export function HybridHabitProvider({ children }: { children: ReactNode }) {
  const { isAuthenticated, isLoading } = useConvexAuth();
  const mode = useHybridDataMode(isAuthenticated, isLoading);

  if (mode === 'cloud') {
    return <CloudHabitProvider>{children}</CloudHabitProvider>;
  }

  return <LocalOnlyProvider>{children}</LocalOnlyProvider>;
}

export function LocalOnlyProvider({ children }: { children: ReactNode }) {
  const local = useLocalHabits();
  return <HabitContext.Provider value={local}>{children}</HabitContext.Provider>;
}

function CloudHabitProvider({ children }: { children: ReactNode }) {
  const cloud = useCachedCloudHabits();
  return <HabitContext.Provider value={cloud}>{children}</HabitContext.Provider>;
}
