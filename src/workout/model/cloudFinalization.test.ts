import { describe, expect, test } from 'vitest';
import { getUnresolvedWorkoutItemIds } from '../../../convex/workoutFinalization';

const optionalSnack = {
  clientId: 'snack-1',
  state: 'pending' as const,
  prescriptions: {
    full: {
      kind: 'reps' as const,
      sourceText: 'Optional curls',
      section: 'snack' as const,
      sets: 1,
    },
  },
};

const fullPath = {
  snackExpectation: 'optional' as const,
};

describe('cloud workout finalization', () => {
  test('ignores an untouched optional snack', () => {
    expect(getUnresolvedWorkoutItemIds(
      [optionalSnack],
      [{ itemClientId: optionalSnack.clientId, state: 'pending' }],
      'full',
      fullPath,
    )).toEqual([]);
  });

  test('requires an optional snack once one of its sets has started', () => {
    expect(getUnresolvedWorkoutItemIds(
      [optionalSnack],
      [{ itemClientId: optionalSnack.clientId, state: 'completed' }],
      'full',
      fullPath,
    )).toEqual([optionalSnack.clientId]);
  });
});
