import { describe, expect, test } from 'vitest';
import { getWeeklyWorkoutStats } from './historyStats';
import { WorkoutState, createWorkoutState } from './workoutReducer';

describe('workout history stats', () => {
  test('summarizes completed sets and active days in a local calendar week', () => {
    const base = createWorkoutState();
    const state: WorkoutState = {
      ...base,
      daysById: {
        a: { id: 'a', sequenceId: 's', sequenceStep: 0, localDate: '2026-08-10', planDay: {} as never, selectedPathId: 'full', status: 'completed', dayNote: '', elapsedSeconds: 0, mainFinished: true, snackFinished: true, advanced: true, createdAt: 1, updatedAt: 1 },
        b: { id: 'b', sequenceId: 's', sequenceStep: 1, localDate: '2026-08-12', planDay: {} as never, selectedPathId: 'short', status: 'skipped', dayNote: '', elapsedSeconds: 0, mainFinished: false, snackFinished: false, advanced: true, createdAt: 1, updatedAt: 1 },
      },
      setsById: {
        one: { id: 'one', dayId: 'a', itemId: 'i', order: 1, state: 'completed', loadUnit: 'kg', loadMode: 'external', createdAt: 1, updatedAt: 1 },
        two: { id: 'two', dayId: 'a', itemId: 'i', order: 2, state: 'completed', loadUnit: 'kg', loadMode: 'external', createdAt: 1, updatedAt: 1 },
      },
    };

    expect(getWeeklyWorkoutStats(state, '2026-08-13')).toEqual({ activeDays: 2, completedDays: 1, skippedDays: 1, completedSets: 2 });
  });
});
