import { describe, expect, test, vi } from 'vitest';
import { createWorkoutState, reduceWorkout, type WorkoutEnvironment } from '../model/workoutReducer';
import { getCurrentWorkoutProgram } from '../model/program';
import {
  adaptWorkoutSnapshot,
  applyBufferedWorkoutCommands,
  executeWorkoutMutationPlan,
  getWorkoutCloudCacheKey,
  getWorkoutCloudOwnerPointerKey,
  parseWorkoutCloudCache,
  planWorkoutCommand,
  reduceWorkoutForClient,
  serializeWorkoutCloudCache,
  type WorkoutBackendMutations,
} from './workoutCloud';

const program = getCurrentWorkoutProgram();

function environment(ids: string[], now = 1_000, localDate = '2026-08-13'): WorkoutEnvironment {
  let index = 0;
  return { now, localDate, createId: () => ids[index++] ?? `generated-${index}` };
}

describe('Convex workout snapshot mapping', () => {
  test('adapts bootstrap and bounded day details into a WorkoutState using client IDs', () => {
    const snapshot = adaptWorkoutSnapshot({
      settings: { clientId: 'settings', loadUnit: 'lb', updatedAt: 10, writeId: 'w' },
      activeSequence: {
        clientId: 'sequence-1', programId: program.programId, programVersion: program.programVersion,
        programSnapshot: program, startingPosition: 0, completedSteps: 1, status: 'active',
        createdAt: 1, updatedAt: 2, writeId: 'w',
      },
      currentDay: null,
      personalExercises: [{ clientId: 'personal-1', name: 'Carry', modality: 'duration', loadSupport: 'dumbbell', createdAt: 3, updatedAt: 4, writeId: 'w' }],
      priorPerformance: [],
    }, [{
      day: {
        clientId: 'day-1', sequenceClientId: 'sequence-1', sequenceStep: 0, localDate: '2026-08-12',
        planDaySnapshot: program.days[0], selectedPathId: 'full', status: 'completed', dayNote: 'Strong',
        elapsedSeconds: 1200, mainFinished: true, snackFinished: false, completedAt: 5, advanced: true,
        createdAt: 1, updatedAt: 5, writeId: 'w',
      },
      items: [{
        clientId: 'item-1', dayClientId: 'day-1', sourceItemId: program.days[0].items[0].id,
        exerciseId: program.days[0].items[0].exerciseId, name: 'Exercise', modality: 'reps', loadSupport: 'dumbbell',
        sections: { full: 'main' }, origin: 'planned', prescriptions: program.days[0].items[0].prescriptions,
        state: 'completed', note: '', createdAt: 1, updatedAt: 4, writeId: 'w',
      }],
      sets: [{
        clientId: 'set-1', dayClientId: 'day-1', itemClientId: 'item-1', order: 1, state: 'completed', reps: 10,
        loadUnit: 'lb', loadMode: 'external', createdAt: 1, updatedAt: 4, writeId: 'w',
      }],
    }]);

    expect(snapshot.settings.loadUnit).toBe('lb');
    expect(snapshot.activeSequenceId).toBe('sequence-1');
    expect(snapshot.sequencesById['sequence-1'].program).toEqual(program);
    expect(snapshot.daysById['day-1']).toMatchObject({ id: 'day-1', sequenceId: 'sequence-1', dayNote: 'Strong' });
    expect(snapshot.itemsById['item-1']).toMatchObject({ id: 'item-1', dayId: 'day-1' });
    expect(snapshot.setsById['set-1']).toMatchObject({ id: 'set-1', itemId: 'item-1' });
    expect(snapshot.personalExercisesById['personal-1'].name).toBe('Carry');
  });
});

describe('workout command mutation planning', () => {
  test('retires the prior sequence before creating a replacement program sequence', () => {
    const firstProgram = { ...program, programVersion: '0.9.0' };
    const firstEnv = environment(['sequence-old']);
    const oldState = reduceWorkout(createWorkoutState(), { type: 'startSequence', program: firstProgram, startingPosition: 0 }, firstEnv);
    const replacementEnv = environment(['sequence-new'], 2_000);
    const replaced = reduceWorkout(oldState, { type: 'startSequence', program, startingPosition: 2 }, replacementEnv);
    const plan = planWorkoutCommand(oldState, replaced, { type: 'startSequence', program, startingPosition: 2 }, replacementEnv, 'write-replace');

    expect(plan.map((operation) => operation.kind)).toEqual(['upsertSequence', 'upsertSequence']);
    expect(plan[0]).toMatchObject({ args: { clientId: 'sequence-old', status: 'retired' } });
    expect(plan[1]).toMatchObject({ args: { clientId: 'sequence-new', status: 'active', startingPosition: 2 } });
  });

  test('plans absolute parent-before-child upserts with stable reducer-created IDs', () => {
    const startEnv = environment(['sequence-1']);
    const empty = createWorkoutState();
    const withSequence = reduceWorkout(empty, { type: 'startSequence', program, startingPosition: 0 }, startEnv);
    const startPlan = planWorkoutCommand(empty, withSequence, { type: 'startSequence', program, startingPosition: 0 }, startEnv, 'write-start');
    expect(startPlan.map((op) => op.kind)).toEqual(['upsertSequence']);

    const dayIds = ['day-1', ...program.days[0].items.flatMap((_, index) => [`item-${index}`, `set-${index}`])];
    const dayEnv = environment(dayIds, 2_000);
    const withDay = reduceWorkout(withSequence, { type: 'selectPath', pathId: 'full' }, dayEnv);
    const dayPlan = planWorkoutCommand(withSequence, withDay, { type: 'selectPath', pathId: 'full' }, dayEnv, 'write-day');

    const kinds = dayPlan.map((op) => op.kind);
    expect(kinds[0]).toBe('upsertDay');
    expect(kinds.indexOf('upsertItem')).toBeGreaterThan(kinds.indexOf('upsertDay'));
    expect(kinds.indexOf('upsertSet')).toBeGreaterThan(kinds.lastIndexOf('upsertItem'));
    expect(dayPlan.find((op) => op.kind === 'upsertDay')).toMatchObject({ args: { clientId: 'day-1', sequenceClientId: 'sequence-1' } });
    expect(dayPlan.find((op) => op.kind === 'upsertItem')).toMatchObject({ args: { dayClientId: 'day-1' } });
  });

  test('uses the atomic finish endpoint without separately upserting advanced day or sequence', () => {
    const startEnv = environment(['sequence-1']);
    let state = reduceWorkout(createWorkoutState(), { type: 'startSequence', program, startingPosition: 0 }, startEnv);
    const ids = ['day-1', ...program.days[0].items.flatMap((_, index) => [`item-${index}`, `set-${index}`])];
    const dayEnv = environment(ids, 2_000);
    state = reduceWorkout(state, { type: 'selectPath', pathId: 'snacks' }, dayEnv);
    for (const item of Object.values(state.itemsById)) {
      state = reduceWorkout(state, { type: 'updateItem', itemId: item.id, updates: { state: 'skipped' } }, environment([], 3_000));
    }
    const finishEnv = environment([], 4_000);
    const finished = reduceWorkout(state, { type: 'finishDay' }, finishEnv);
    const plan = planWorkoutCommand(state, finished, { type: 'finishDay' }, finishEnv, 'write-finish');

    expect(plan).toEqual([{
      kind: 'finishDay',
      args: { dayClientId: 'day-1', localDate: '2026-08-13', completedAt: 4_000, writeId: 'write-finish:finishDay:day-1' },
    }]);
  });

  test('materializes a skipped unopened day before calling the atomic skip endpoint', () => {
    const startEnv = environment(['sequence-1']);
    const state = reduceWorkout(createWorkoutState(), { type: 'startSequence', program, startingPosition: 0 }, startEnv);
    const ids = ['day-1', ...program.days[0].items.flatMap((_, index) => [`item-${index}`, `set-${index}`])];
    const skipEnv = environment(ids, 2_000);
    const skipped = reduceWorkout(state, { type: 'skipDay', reason: 'Travel' }, skipEnv);
    const plan = planWorkoutCommand(state, skipped, { type: 'skipDay', reason: 'Travel' }, skipEnv, 'write-skip');

    expect(plan[0]).toMatchObject({ kind: 'upsertDay', args: { clientId: 'day-1', status: 'draft', advanced: false } });
    expect(plan.at(-1)).toEqual({
      kind: 'skipDay',
      args: { dayClientId: 'day-1', localDate: '2026-08-13', completedAt: 2_000, skipReason: 'Travel', writeId: 'write-skip:skipDay:day-1' },
    });
    expect(plan.slice(0, -1).some((op) => op.kind === 'upsertSequence')).toBe(false);
  });

  test('routes historical edits and deletes to their Convex endpoints', () => {
    const startEnv = environment(['sequence-1']);
    let state = reduceWorkout(createWorkoutState(), { type: 'startSequence', program, startingPosition: 0 }, startEnv);
    const ids = ['day-1', ...program.days[0].items.flatMap((_, index) => [`item-${index}`, `set-${index}`])];
    state = reduceWorkout(state, { type: 'selectPath', pathId: 'full' }, environment(ids, 2_000));
    const item = Object.values(state.itemsById)[0];
    const historicalState = { ...state, currentDayId: undefined };
    const edited = reduceWorkoutForClient(historicalState, { type: 'updateItem', itemId: item.id, updates: { note: 'Edited later' } }, environment([], 5_000));
    expect(edited.itemsById[item.id].note).toBe('Edited later');
    const editPlan = planWorkoutCommand(historicalState, edited, { type: 'updateItem', itemId: item.id, updates: { note: 'Edited later' } }, environment([], 5_000), 'write-edit');
    expect(editPlan).toHaveLength(1);
    expect(editPlan[0]).toMatchObject({ kind: 'upsertItem', args: { clientId: item.id, note: 'Edited later' } });

    const deleted = reduceWorkout(state, { type: 'deleteDay', dayId: 'day-1' }, environment([], 6_000));
    expect(planWorkoutCommand(state, deleted, { type: 'deleteDay', dayId: 'day-1' }, environment([], 6_000), 'write-delete'))
      .toEqual([{ kind: 'deleteDay', args: { dayClientId: 'day-1' } }]);
  });
});

describe('in-memory pre-auth command projection', () => {
  test('replays synchronous commands with their captured environments and stable IDs', () => {
    const projected = applyBufferedWorkoutCommands(createWorkoutState(), [
      { command: { type: 'startSequence', program, startingPosition: 0 }, env: environment(['sequence-stable']), writeId: 'w1' },
      { command: { type: 'selectPath', pathId: 'full' }, env: environment(['day-stable', ...program.days[0].items.flatMap((_, index) => [`item-stable-${index}`, `set-stable-${index}`])], 2_000), writeId: 'w2' },
    ]);

    expect(projected.activeSequenceId).toBe('sequence-stable');
    expect(projected.currentDayId).toBe('day-stable');
    expect(Object.keys(projected.itemsById)[0]).toBe('item-stable-0');
  });
});

describe('workout mutation execution', () => {
  test('awaits mutations in plan order', async () => {
    const calls: string[] = [];
    const mutations = Object.fromEntries([
      'upsertSettings', 'upsertSequence', 'upsertDay', 'upsertPersonalExercise', 'upsertItem', 'upsertSet',
      'finishDay', 'skipDay', 'deleteDay',
    ].map((name) => [name, vi.fn(async () => { calls.push(name); })])) as unknown as WorkoutBackendMutations;

    await executeWorkoutMutationPlan([
      { kind: 'upsertDay', args: {} as never },
      { kind: 'upsertItem', args: {} as never },
      { kind: 'upsertSet', args: {} as never },
    ], mutations);

    expect(calls).toEqual(['upsertDay', 'upsertItem', 'upsertSet']);
  });
});

describe('deployment-scoped workout cache', () => {
  test('uses a versioned deployment-and-owner key and rejects another cache scope', () => {
    const first = 'https://first.convex.cloud';
    const second = 'https://second.convex.cloud';
    expect(getWorkoutCloudOwnerPointerKey(first)).not.toBe(getWorkoutCloudOwnerPointerKey(second));
    expect(getWorkoutCloudCacheKey(first, 'owner-a')).not.toBe(getWorkoutCloudCacheKey(second, 'owner-a'));
    expect(getWorkoutCloudCacheKey(first, 'owner-a')).not.toBe(getWorkoutCloudCacheKey(first, 'owner-b'));

    const state = createWorkoutState();
    const serialized = serializeWorkoutCloudCache(first, state, 'owner-a');
    expect(parseWorkoutCloudCache(serialized, first, 'owner-a')).toEqual(state);
    expect(parseWorkoutCloudCache(serialized, second, 'owner-a')).toBeUndefined();
    expect(parseWorkoutCloudCache(serialized, first, 'owner-b')).toBeUndefined();
    expect(parseWorkoutCloudCache(JSON.stringify({ schemaVersion: 2, deployment: first, ownerKey: 'owner-a', state }), first, 'owner-a')).toBeUndefined();
  });
});
