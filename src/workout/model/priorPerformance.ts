import type { WorkoutItem, WorkoutSet, WorkoutState } from './workoutReducer';

export type PriorPerformance = {
  localDate: string;
  item: WorkoutItem;
  sets: WorkoutSet[];
};

export type PriorPerformanceByExercise = Record<string, PriorPerformance>;

export function getPriorPerformanceFromState(
  state: WorkoutState,
  exerciseId: string,
  beforeLocalDate?: string,
): PriorPerformance | undefined {
  const item = Object.values(state.itemsById)
    .filter((candidate) => candidate.exerciseId === exerciseId && candidate.state === 'completed')
    .filter((candidate) => {
      const day = state.daysById[candidate.dayId];
      return day && (!beforeLocalDate || day.localDate < beforeLocalDate);
    })
    .sort((left, right) => {
      const leftDay = state.daysById[left.dayId];
      const rightDay = state.daysById[right.dayId];
      return rightDay.localDate.localeCompare(leftDay.localDate) || right.updatedAt - left.updatedAt;
    })[0];

  if (!item) return undefined;
  return {
    localDate: state.daysById[item.dayId].localDate,
    item,
    sets: Object.values(state.setsById)
      .filter((set) => set.itemId === item.id)
      .sort((left, right) => left.order - right.order),
  };
}
