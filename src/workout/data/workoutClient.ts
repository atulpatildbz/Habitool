import { PriorPerformanceByExercise } from '../model/priorPerformance';
import { WorkoutCommand, WorkoutEnvironment, WorkoutState } from '../model/workoutReducer';

export type WorkoutReadiness = 'loading' | 'ready' | 'error';

export type WorkoutClient = {
  state: WorkoutState;
  readiness: WorkoutReadiness;
  syncStatus: 'local' | 'syncing' | 'synced' | 'error';
  error?: string;
  priorPerformance: PriorPerformanceByExercise;
  dispatch: (command: WorkoutCommand, env?: Partial<WorkoutEnvironment>) => void;
  history: (from?: string, to?: string) => WorkoutState['daysById'][string][];
  dayDetail: (dayId: string) => {
    day?: WorkoutState['daysById'][string];
    items: WorkoutState['itemsById'][string][];
    sets: WorkoutState['setsById'][string][];
  };
};
