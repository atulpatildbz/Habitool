import { useCallback, useEffect, useState } from 'react';
import { localDateFromTimestamp } from '../model/date';
import { getPriorPerformanceFromState } from '../model/priorPerformance';
import { getDayItems, getItemSets, reduceWorkout, WorkoutCommand, WorkoutEnvironment, WorkoutState } from '../model/workoutReducer';
import { WorkoutClient } from './workoutClient';
import { loadWorkoutState, saveWorkoutState } from './workoutStorage';

function createId(): string {
  return globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export function useLocalWorkoutClient(): WorkoutClient {
  const [state, setState] = useState<WorkoutState>(loadWorkoutState);

  useEffect(() => {
    saveWorkoutState(state);
  }, [state]);

  const dispatch = useCallback((command: WorkoutCommand, override?: Partial<WorkoutEnvironment>) => {
    const now = override?.now ?? Date.now();
    const env: WorkoutEnvironment = {
      now,
      localDate: override?.localDate ?? localDateFromTimestamp(now),
      createId: override?.createId ?? createId,
    };
    setState((current) => reduceWorkout(current, command, env));
  }, []);

  return {
    state,
    readiness: 'ready',
    syncStatus: 'local',
    priorPerformance: Object.fromEntries(
      (Object.values(state.itemsById) as WorkoutState['itemsById'][string][]).map((item) => [
        item.exerciseId,
        getPriorPerformanceFromState(
          state,
          item.exerciseId,
          state.currentDayId ? state.daysById[state.currentDayId]?.localDate : undefined,
        ),
      ]).filter((entry) => entry[1]),
    ),
    dispatch,
    history: (from, to) => (Object.values(state.daysById) as WorkoutState['daysById'][string][])
      .filter((day) => (!from || day.localDate >= from) && (!to || day.localDate <= to))
      .sort((a, b) => b.localDate.localeCompare(a.localDate)),
    dayDetail: (dayId) => {
      const items = getDayItems(state, dayId);
      return { day: state.daysById[dayId], items, sets: items.flatMap((item) => getItemSets(state, item.id)) };
    },
  };
}
