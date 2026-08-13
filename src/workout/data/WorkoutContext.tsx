import { createContext, ReactNode, useContext } from 'react';
import { useConvexAuth } from 'convex/react';
import { useHybridDataMode } from '../../hooks/useHybridDataMode';
import { WorkoutClient } from './workoutClient';
import { useCachedCloudWorkoutClient } from './useCachedCloudWorkoutClient';
import { useLocalWorkoutClient } from './useLocalWorkoutClient';

const WorkoutContext = createContext<WorkoutClient | null>(null);

export function HybridWorkoutProvider({ deployment, children }: { deployment: string; children: ReactNode }) {
  const { isAuthenticated, isLoading } = useConvexAuth();
  const mode = useHybridDataMode(isAuthenticated, isLoading);
  return mode === 'cloud'
    ? <CloudWorkoutProvider deployment={deployment}>{children}</CloudWorkoutProvider>
    : <LocalWorkoutProvider>{children}</LocalWorkoutProvider>;
}

export function LocalWorkoutProvider({ children }: { children: ReactNode }) {
  const client = useLocalWorkoutClient();
  return <WorkoutContext.Provider value={client}>{children}</WorkoutContext.Provider>;
}

function CloudWorkoutProvider({ deployment, children }: { deployment: string; children: ReactNode }) {
  const client = useCachedCloudWorkoutClient(deployment);
  return <WorkoutContext.Provider value={client}>{children}</WorkoutContext.Provider>;
}

export function WorkoutProvider({ client, children }: { client: WorkoutClient; children: ReactNode }) {
  return <WorkoutContext.Provider value={client}>{children}</WorkoutContext.Provider>;
}

export function useWorkout(): WorkoutClient {
  const value = useContext(WorkoutContext);
  if (!value) throw new Error('useWorkout must be used inside a WorkoutProvider');
  return value;
}
