import type { PriorPerformanceByExercise } from '../model/priorPerformance';
import { createWorkoutState, reduceWorkout, type WorkoutCommand, type WorkoutEnvironment, type WorkoutState } from '../model/workoutReducer';

export const WORKOUT_CLOUD_CACHE_VERSION = 1;
const WORKOUT_CLOUD_CACHE_PREFIX = 'habitool:workout:cloud:v1';

export type WorkoutBootstrapPayload = {
  settings: any | null;
  activeSequence: any | null;
  currentDay: WorkoutDayBundlePayload | null;
  personalExercises: any[];
  priorPerformance?: any[];
};

export type WorkoutDayBundlePayload = { day: any; items: any[]; sets: any[]; priorPerformance?: any[] };

export function adaptPriorPerformance(rows: any[] = []): PriorPerformanceByExercise {
  return Object.fromEntries(rows.map((row) => [row.exerciseId, {
    localDate: row.localDate,
    item: mapItem(row.item),
    sets: (row.sets ?? []).map(mapSet),
  }]));
}

export type WorkoutMutationOperation =
  | { kind: 'upsertSettings'; args: any }
  | { kind: 'upsertSequence'; args: any }
  | { kind: 'upsertDay'; args: any }
  | { kind: 'upsertPersonalExercise'; args: any }
  | { kind: 'upsertItem'; args: any }
  | { kind: 'upsertSet'; args: any }
  | { kind: 'finishDay'; args: any }
  | { kind: 'skipDay'; args: any }
  | { kind: 'deleteDay'; args: any };

export type WorkoutBackendMutations = {
  [K in WorkoutMutationOperation['kind']]: (args: Extract<WorkoutMutationOperation, { kind: K }>['args']) => Promise<unknown>;
};

function mapSequence(row: any): WorkoutState['sequencesById'][string] {
  return {
    id: row.clientId,
    program: row.programSnapshot,
    startingPosition: row.startingPosition,
    completedSteps: row.completedSteps,
    lastAdvancedLocalDate: row.lastAdvancedLocalDate,
    status: row.status,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function mapDay(row: any): WorkoutState['daysById'][string] {
  return {
    id: row.clientId,
    sequenceId: row.sequenceClientId,
    sequenceStep: row.sequenceStep,
    localDate: row.localDate,
    planDay: row.planDaySnapshot,
    selectedPathId: row.selectedPathId,
    status: row.status,
    dayNote: row.dayNote,
    skipReason: row.skipReason,
    startedAt: row.startedAt,
    timerStartedAt: row.timerStartedAt,
    elapsedSeconds: row.elapsedSeconds,
    mainFinished: row.mainFinished,
    snackFinished: row.snackFinished,
    completedAt: row.completedAt,
    advanced: row.advanced,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function mapItem(row: any): WorkoutState['itemsById'][string] {
  return {
    id: row.clientId,
    dayId: row.dayClientId,
    sourceItemId: row.sourceItemId,
    exerciseId: row.exerciseId,
    name: row.name,
    modality: row.modality,
    loadSupport: row.loadSupport,
    unilateral: row.unilateral,
    sections: row.sections,
    origin: row.origin,
    prescriptions: row.prescriptions,
    state: row.state,
    note: row.note,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function mapSet(row: any): WorkoutState['setsById'][string] {
  return {
    id: row.clientId,
    dayId: row.dayClientId,
    itemId: row.itemClientId,
    order: row.order,
    state: row.state,
    reps: row.reps,
    durationSeconds: row.durationSeconds,
    load: row.load,
    loadUnit: row.loadUnit,
    loadMode: row.loadMode,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function addBundle(state: WorkoutState, bundle: WorkoutDayBundlePayload | null | undefined): void {
  if (!bundle?.day) return;
  const day = mapDay(bundle.day);
  state.daysById[day.id] = day;
  for (const raw of bundle.items ?? []) {
    const item = mapItem(raw);
    state.itemsById[item.id] = item;
  }
  for (const raw of bundle.sets ?? []) {
    const set = mapSet(raw);
    state.setsById[set.id] = set;
  }
}

export function adaptWorkoutSnapshot(bootstrap: WorkoutBootstrapPayload, details: WorkoutDayBundlePayload[] = []): WorkoutState {
  const state = createWorkoutState();
  if (bootstrap.settings) state.settings = { loadUnit: bootstrap.settings.loadUnit };
  if (bootstrap.activeSequence) {
    const sequence = mapSequence(bootstrap.activeSequence);
    state.activeSequenceId = sequence.id;
    state.sequencesById[sequence.id] = sequence;
  }
  for (const raw of bootstrap.personalExercises ?? []) {
    state.personalExercisesById[raw.clientId] = {
      id: raw.clientId,
      name: raw.name,
      modality: raw.modality,
      loadSupport: raw.loadSupport,
      unilateral: raw.unilateral,
      createdAt: raw.createdAt,
      updatedAt: raw.updatedAt,
    };
  }
  addBundle(state, bootstrap.currentDay);
  if (bootstrap.currentDay?.day) state.currentDayId = bootstrap.currentDay.day.clientId;
  for (const detail of details) addBundle(state, detail);
  return state;
}

function writeId(base: string, kind: string, id: string): string {
  return `${base}:${kind}:${id}`;
}

function settingsArgs(state: WorkoutState, now: number, baseWriteId: string) {
  return { clientId: 'settings', loadUnit: state.settings.loadUnit, updatedAt: now, writeId: writeId(baseWriteId, 'settings', 'settings') };
}

function sequenceArgs(sequence: WorkoutState['sequencesById'][string], baseWriteId: string) {
  return {
    clientId: sequence.id,
    programId: sequence.program.programId,
    programVersion: sequence.program.programVersion,
    programSnapshot: sequence.program,
    startingPosition: sequence.startingPosition,
    completedSteps: sequence.completedSteps,
    lastAdvancedLocalDate: sequence.lastAdvancedLocalDate,
    status: sequence.status,
    createdAt: sequence.createdAt,
    updatedAt: sequence.updatedAt,
    writeId: writeId(baseWriteId, 'sequence', sequence.id),
  };
}

function dayArgs(day: WorkoutState['daysById'][string], baseWriteId: string, lifecycleOverride?: { status: 'draft' | 'inProgress'; advanced: false; completedAt?: undefined; skipReason?: undefined }) {
  return {
    clientId: day.id,
    sequenceClientId: day.sequenceId,
    sequenceStep: day.sequenceStep,
    localDate: day.localDate,
    planDaySnapshot: day.planDay,
    selectedPathId: day.selectedPathId,
    status: lifecycleOverride?.status ?? day.status,
    dayNote: day.dayNote,
    skipReason: lifecycleOverride ? undefined : day.skipReason,
    startedAt: day.startedAt,
    timerStartedAt: day.timerStartedAt,
    elapsedSeconds: day.elapsedSeconds,
    mainFinished: day.mainFinished,
    snackFinished: day.snackFinished,
    completedAt: lifecycleOverride ? undefined : day.completedAt,
    advanced: lifecycleOverride?.advanced ?? day.advanced,
    createdAt: day.createdAt,
    updatedAt: day.updatedAt,
    writeId: writeId(baseWriteId, 'day', day.id),
  };
}

function itemArgs(item: WorkoutState['itemsById'][string], baseWriteId: string) {
  return {
    clientId: item.id,
    dayClientId: item.dayId,
    sourceItemId: item.sourceItemId,
    exerciseId: item.exerciseId,
    name: item.name,
    modality: item.modality,
    loadSupport: item.loadSupport,
    unilateral: item.unilateral,
    sections: item.sections,
    origin: item.origin,
    prescriptions: item.prescriptions,
    state: item.state,
    note: item.note,
    createdAt: item.createdAt,
    updatedAt: item.updatedAt,
    writeId: writeId(baseWriteId, 'item', item.id),
  };
}

function setArgs(set: WorkoutState['setsById'][string], baseWriteId: string) {
  return {
    clientId: set.id,
    dayClientId: set.dayId,
    itemClientId: set.itemId,
    order: set.order,
    state: set.state,
    reps: set.reps,
    durationSeconds: set.durationSeconds,
    load: set.load,
    loadUnit: set.loadUnit,
    loadMode: set.loadMode,
    createdAt: set.createdAt,
    updatedAt: set.updatedAt,
    writeId: writeId(baseWriteId, 'set', set.id),
  };
}

function personalExerciseArgs(exercise: WorkoutState['personalExercisesById'][string], baseWriteId: string) {
  return {
    clientId: exercise.id,
    name: exercise.name,
    modality: exercise.modality,
    loadSupport: exercise.loadSupport,
    unilateral: exercise.unilateral,
    createdAt: exercise.createdAt,
    updatedAt: exercise.updatedAt,
    writeId: writeId(baseWriteId, 'personalExercise', exercise.id),
  };
}

function bundleUpserts(state: WorkoutState, dayId: string, baseWriteId: string, lifecycleOverride?: { status: 'draft' | 'inProgress'; advanced: false }): WorkoutMutationOperation[] {
  const day = state.daysById[dayId];
  if (!day) return [];
  const items = Object.values(state.itemsById).filter((item) => item.dayId === dayId).sort((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id));
  const itemIds = new Set(items.map((item) => item.id));
  const sets = Object.values(state.setsById).filter((set) => itemIds.has(set.itemId)).sort((a, b) => a.createdAt - b.createdAt || a.order - b.order || a.id.localeCompare(b.id));
  return [
    { kind: 'upsertDay', args: dayArgs(day, baseWriteId, lifecycleOverride) },
    ...items.map((item): WorkoutMutationOperation => ({ kind: 'upsertItem', args: itemArgs(item, baseWriteId) })),
    ...sets.map((set): WorkoutMutationOperation => ({ kind: 'upsertSet', args: setArgs(set, baseWriteId) })),
  ];
}

export function planWorkoutCommand(
  before: WorkoutState,
  after: WorkoutState,
  command: WorkoutCommand,
  env: WorkoutEnvironment,
  baseWriteId: string,
): WorkoutMutationOperation[] {
  if (command.type === 'updateSettings') return [{ kind: 'upsertSettings', args: settingsArgs(after, env.now, baseWriteId) }];
  if (command.type === 'startSequence') {
    const operations: WorkoutMutationOperation[] = [];
    const retired = Object.values(after.sequencesById).filter((sequence) =>
      sequence.status === 'retired' && before.sequencesById[sequence.id]?.status === 'active'
    );
    operations.push(...retired.map((sequence) => ({
      kind: 'upsertSequence' as const,
      args: sequenceArgs(sequence, baseWriteId),
    })));
    const sequence = after.activeSequenceId ? after.sequencesById[after.activeSequenceId] : undefined;
    if (sequence) operations.push({ kind: 'upsertSequence', args: sequenceArgs(sequence, baseWriteId) });
    return operations;
  }
  if (command.type === 'deleteDay') return before.daysById[command.dayId] ? [{ kind: 'deleteDay', args: { dayClientId: command.dayId } }] : [];

  if (command.type === 'finishDay' || command.type === 'skipDay') {
    const dayId = before.currentDayId ?? Object.keys(after.daysById).find((id) => !before.daysById[id]);
    if (!dayId) return [];
    const day = after.daysById[dayId];
    if (!day) return [];
    const operations = before.daysById[dayId]
      ? []
      : bundleUpserts(after, dayId, baseWriteId, { status: day.startedAt ? 'inProgress' : 'draft', advanced: false });
    if (command.type === 'finishDay') {
      operations.push({ kind: 'finishDay', args: { dayClientId: dayId, localDate: env.localDate, completedAt: env.now, writeId: writeId(baseWriteId, 'finishDay', dayId) } });
    } else {
      operations.push({ kind: 'skipDay', args: { dayClientId: dayId, localDate: env.localDate, completedAt: env.now, skipReason: command.reason?.trim() || undefined, writeId: writeId(baseWriteId, 'skipDay', dayId) } });
    }
    return operations;
  }

  if (command.type === 'selectPath') {
    const dayId = after.currentDayId;
    if (!dayId) return [];
    if (!before.daysById[dayId]) return bundleUpserts(after, dayId, baseWriteId);
    return [{ kind: 'upsertDay', args: dayArgs(after.daysById[dayId], baseWriteId) }];
  }
  if (command.type === 'addExercise') {
    const operations: WorkoutMutationOperation[] = [];
    const newPersonal = Object.values(after.personalExercisesById).filter((row) => !before.personalExercisesById[row.id]);
    operations.push(...newPersonal.map((row) => ({ kind: 'upsertPersonalExercise' as const, args: personalExerciseArgs(row, baseWriteId) })));
    const newItems = Object.values(after.itemsById).filter((row) => !before.itemsById[row.id]);
    operations.push(...newItems.map((row) => ({ kind: 'upsertItem' as const, args: itemArgs(row, baseWriteId) })));
    const newSets = Object.values(after.setsById).filter((row) => !before.setsById[row.id]);
    operations.push(...newSets.map((row) => ({ kind: 'upsertSet' as const, args: setArgs(row, baseWriteId) })));
    return operations;
  }
  if (command.type === 'addSet') {
    return Object.values(after.setsById)
      .filter((row) => !before.setsById[row.id])
      .map((row) => ({ kind: 'upsertSet' as const, args: setArgs(row, baseWriteId) }));
  }
  if (command.type === 'updateItem') {
    const row = after.itemsById[command.itemId];
    return row ? [{ kind: 'upsertItem', args: itemArgs(row, baseWriteId) }] : [];
  }
  if (command.type === 'updateSet') {
    const row = after.setsById[command.setId];
    return row ? [{ kind: 'upsertSet', args: setArgs(row, baseWriteId) }] : [];
  }

  const dayId = after.currentDayId;
  const day = dayId ? after.daysById[dayId] : undefined;
  return day ? [{ kind: 'upsertDay', args: dayArgs(day, baseWriteId) }] : [];
}

export async function executeWorkoutMutationPlan(plan: WorkoutMutationOperation[], mutations: WorkoutBackendMutations): Promise<void> {
  for (const operation of plan) await mutations[operation.kind](operation.args);
}

export type BufferedWorkoutCommand = {
  command: WorkoutCommand;
  env: WorkoutEnvironment;
  writeId: string;
};

/** Extends the reducer seam only for edits to already-loaded historical entries. */
export function reduceWorkoutForClient(state: WorkoutState, command: WorkoutCommand, env: WorkoutEnvironment): WorkoutState {
  if (command.type === 'updateItem' && !state.currentDayId) {
    const item = state.itemsById[command.itemId];
    return item ? { ...state, itemsById: { ...state.itemsById, [item.id]: { ...item, ...command.updates, updatedAt: env.now } } } : state;
  }
  if (command.type === 'updateSet' && !state.currentDayId) {
    const set = state.setsById[command.setId];
    return set ? { ...state, setsById: { ...state.setsById, [set.id]: { ...set, ...command.updates, updatedAt: env.now } } } : state;
  }
  return reduceWorkout(state, command, env);
}

export function applyBufferedWorkoutCommands(base: WorkoutState, buffered: BufferedWorkoutCommand[]): WorkoutState {
  return buffered.reduce((state, entry) => reduceWorkoutForClient(state, entry.command, entry.env), base);
}

export async function replayBufferedWorkoutCommands(
  base: WorkoutState,
  buffered: BufferedWorkoutCommand[],
  mutations: WorkoutBackendMutations,
): Promise<WorkoutState> {
  let state = base;
  for (const entry of buffered) {
    try {
      const next = reduceWorkoutForClient(state, entry.command, entry.env);
      await executeWorkoutMutationPlan(planWorkoutCommand(state, next, entry.command, entry.env, entry.writeId), mutations);
      state = next;
    } catch {
      // Best-effort replay: keep processing independent commands after a failed one.
    }
  }
  return state;
}

export function getWorkoutCloudOwnerPointerKey(deployment: string): string {
  return `${WORKOUT_CLOUD_CACHE_PREFIX}:${encodeURIComponent(deployment)}:owner`;
}

export function getWorkoutCloudCacheKey(deployment: string, ownerKey: string): string {
  return `${WORKOUT_CLOUD_CACHE_PREFIX}:${encodeURIComponent(deployment)}:${encodeURIComponent(ownerKey)}`;
}

export function serializeWorkoutCloudCache(deployment: string, state: WorkoutState, ownerKey?: string): string {
  return JSON.stringify({ schemaVersion: WORKOUT_CLOUD_CACHE_VERSION, deployment, ownerKey, state });
}

function isWorkoutState(value: any): value is WorkoutState {
  return value?.schemaVersion === 1 && value.settings && value.sequencesById && value.daysById && value.itemsById && value.setsById && value.personalExercisesById;
}

export function parseWorkoutCloudCache(raw: string | null, deployment: string, ownerKey?: string): WorkoutState | undefined {
  if (!raw) return undefined;
  try {
    const envelope = JSON.parse(raw);
    if (
      envelope?.schemaVersion !== WORKOUT_CLOUD_CACHE_VERSION ||
      envelope.deployment !== deployment ||
      envelope.ownerKey !== ownerKey ||
      !isWorkoutState(envelope.state)
    ) return undefined;
    return envelope.state;
  } catch {
    return undefined;
  }
}
