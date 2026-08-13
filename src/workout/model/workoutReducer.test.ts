import { describe, expect, test } from 'vitest';
import { getCurrentWorkoutProgram } from './program';
import { createWorkoutState, getCurrentPlanDay, reduceWorkout } from './workoutReducer';

const program = getCurrentWorkoutProgram();
const env = {
  localDate: '2026-08-13',
  now: 1_766_000_000_000,
  createId: (() => {
    let next = 0;
    return () => `id-${++next}`;
  })(),
};

describe('workout tracker', () => {
  test('starts the sequence from the plan day the user chooses', () => {
    const state = reduceWorkout(createWorkoutState(), {
      type: 'startSequence',
      program,
      startingPosition: 3,
    }, env);

    expect(getCurrentPlanDay(state)?.name).toBe('Upper B · back + chest');
    expect(state.activeSequenceId).toBeTruthy();
    expect(Object.keys(state.daysById)).toHaveLength(0);
  });

  test('switches paths without discarding work already entered', () => {
    let state = reduceWorkout(createWorkoutState(), {
      type: 'startSequence',
      program,
      startingPosition: 0,
    }, env);
    state = reduceWorkout(state, { type: 'selectPath', pathId: 'full' }, env);
    const dayId = state.currentDayId!;
    const item = Object.values(state.itemsById).find((candidate) => candidate.sourceItemId === 'upperA-dbBenchPress')!;
    const set = Object.values(state.setsById).find((candidate) => candidate.itemId === item.id)!;

    state = reduceWorkout(state, {
      type: 'updateSet',
      setId: set.id,
      updates: { reps: 8, load: 20, state: 'completed' },
    }, env);
    state = reduceWorkout(state, { type: 'selectPath', pathId: 'short' }, env);

    expect(state.daysById[dayId].selectedPathId).toBe('short');
    expect(state.setsById[set.id]).toMatchObject({ reps: 8, load: 20, state: 'completed' });
  });

  test('uses the selected path section and preserves notes, timing, and logged sets', () => {
    let state = reduceWorkout(createWorkoutState(), {
      type: 'startSequence',
      program,
      startingPosition: 0,
    }, env);
    state = reduceWorkout(state, { type: 'selectPath', pathId: 'snacks' }, env);
    const row = Object.values(state.itemsById).find((item) => item.sourceItemId === 'upperA-pullUps')!;
    const set = Object.values(state.setsById).find((candidate) => candidate.itemId === row.id)!;

    expect(row.sections.snacks).toBe('snack');

    state = reduceWorkout(state, { type: 'startTimer' }, env);
    state = reduceWorkout(state, { type: 'updateDayNote', note: 'Felt strong' }, { ...env, now: env.now + 1_000 });
    state = reduceWorkout(state, { type: 'updateItem', itemId: row.id, updates: { note: 'Controlled' } }, env);
    state = reduceWorkout(state, { type: 'updateSet', setId: set.id, updates: { reps: 8, load: 12, state: 'completed' } }, env);
    state = reduceWorkout(state, { type: 'stopTimer' }, { ...env, now: env.now + 61_000 });

    expect(state.daysById[state.currentDayId!]).toMatchObject({ dayNote: 'Felt strong', elapsedSeconds: 61 });
    expect(state.itemsById[row.id].note).toBe('Controlled');
    expect(state.setsById[set.id]).toMatchObject({ reps: 8, load: 12, loadUnit: 'kg' });
  });

  test('skips a day once and blocks opening the next step on the same date', () => {
    let state = reduceWorkout(createWorkoutState(), { type: 'startSequence', program, startingPosition: 6 }, env);
    state = reduceWorkout(state, { type: 'skipDay', reason: 'Travel' }, env);
    const skipped = Object.values(state.daysById)[0];

    expect(skipped).toMatchObject({ status: 'skipped', skipReason: 'Travel', advanced: true });
    expect(getCurrentPlanDay(state)?.name).toBe('Upper A · chest + back');
    expect(() => reduceWorkout(state, { type: 'selectPath', pathId: 'full' }, env)).toThrow(/tomorrow/i);
  });

  test('extras and settings keep the unit stored on historical sets', () => {
    let state = reduceWorkout(createWorkoutState(), { type: 'startSequence', program, startingPosition: 0 }, env);
    state = reduceWorkout(state, { type: 'selectPath', pathId: 'full' }, env);
    state = reduceWorkout(state, {
      type: 'addExercise',
      section: 'main',
      personal: { name: 'Band pull-apart', modality: 'reps', loadSupport: 'none' },
    }, env);
    const extra = Object.values(state.itemsById).find((item) => item.name === 'Band pull-apart')!;
    const set = Object.values(state.setsById).find((row) => row.itemId === extra.id)!;
    state = reduceWorkout(state, { type: 'updateSettings', loadUnit: 'lb' }, env);

    expect(extra.origin).toBe('personalExtra');
    expect(Object.values(state.personalExercisesById)[0].name).toBe('Band pull-apart');
    expect(state.settings.loadUnit).toBe('lb');
    expect(state.setsById[set.id].loadUnit).toBe('kg');
  });

  test('an optional full-path snack becomes unresolved after logging starts', () => {
    let state = reduceWorkout(createWorkoutState(), { type: 'startSequence', program, startingPosition: 0 }, env);
    state = reduceWorkout(state, { type: 'selectPath', pathId: 'full' }, env);
    for (const item of Object.values(state.itemsById).filter((candidate) => candidate.dayId === state.currentDayId && candidate.prescriptions.full?.section === 'main')) {
      state = reduceWorkout(state, { type: 'updateItem', itemId: item.id, updates: { state: 'completed' } }, env);
    }
    const snack = Object.values(state.itemsById).find((item) => item.prescriptions.full?.section === 'snack')!;
    const set = Object.values(state.setsById).find((row) => row.itemId === snack.id)!;
    state = reduceWorkout(state, { type: 'updateSet', setId: set.id, updates: { reps: 10, state: 'completed' } }, env);

    expect(() => reduceWorkout(state, { type: 'finishDay' }, env)).toThrow(/unresolved/i);
  });

  test('finishes only after required work is resolved and advances once', () => {
    let state = reduceWorkout(createWorkoutState(), {
      type: 'startSequence',
      program,
      startingPosition: 0,
    }, env);
    state = reduceWorkout(state, { type: 'selectPath', pathId: 'snacks' }, env);

    expect(() => reduceWorkout(state, { type: 'finishDay' }, env)).toThrow(/unresolved/i);

    for (const item of Object.values(state.itemsById).filter((candidate) => candidate.dayId === state.currentDayId && candidate.prescriptions.snacks)) {
      state = reduceWorkout(state, { type: 'updateItem', itemId: item.id, updates: { state: 'skipped' } }, env);
    }
    state = reduceWorkout(state, { type: 'finishDay' }, env);
    const once = state.sequencesById[state.activeSequenceId!].completedSteps;
    state = reduceWorkout(state, { type: 'finishDay' }, env);

    expect(once).toBe(1);
    expect(state.sequencesById[state.activeSequenceId!].completedSteps).toBe(1);
    expect(getCurrentPlanDay(state)?.name).toBe('Lower A · squat emphasis');
  });
});
