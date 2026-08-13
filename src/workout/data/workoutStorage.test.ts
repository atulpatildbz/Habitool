// @vitest-environment jsdom
import { describe, expect, test } from 'vitest';
import { createWorkoutState } from '../model/workoutReducer';
import { parseWorkoutStorage } from './workoutStorage';

describe('workout local persistence', () => {
  test('loads the versioned envelope and safely rejects malformed or future state', () => {
    const state = createWorkoutState();
    expect(parseWorkoutStorage(JSON.stringify({ schemaVersion: 1, state }))).toEqual(state);
    expect(parseWorkoutStorage('{not json')).toEqual(createWorkoutState());
    expect(parseWorkoutStorage(JSON.stringify({ schemaVersion: 2, state }))).toEqual(createWorkoutState());
  });
});
