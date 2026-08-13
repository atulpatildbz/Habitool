import { localWeekRange } from './date';
import { WorkoutState } from './workoutReducer';

export type WeeklyWorkoutStats = {
  activeDays: number;
  completedDays: number;
  skippedDays: number;
  completedSets: number;
};

export function getWeeklyWorkoutStats(state: WorkoutState, localDate: string): WeeklyWorkoutStats {
  const { from, to } = localWeekRange(localDate);
  const days = Object.values(state.daysById).filter((day) => day.localDate >= from && day.localDate <= to);
  const dayIds = new Set(days.map((day) => day.id));
  return {
    activeDays: days.length,
    completedDays: days.filter((day) => day.status === 'completed').length,
    skippedDays: days.filter((day) => day.status === 'skipped').length,
    completedSets: Object.values(state.setsById).filter((set) => dayIds.has(set.dayId) && set.state === 'completed').length,
  };
}
