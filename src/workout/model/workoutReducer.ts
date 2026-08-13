import {
  ExerciseModality,
  LoadSupport,
  LoadUnit,
  WorkoutPathId,
  WorkoutPrescription,
  WorkoutProgram,
  WorkoutProgramDay,
  WorkoutSection,
} from './types';

export type WorkoutSequence = {
  id: string;
  program: WorkoutProgram;
  startingPosition: number;
  completedSteps: number;
  lastAdvancedLocalDate?: string;
  status: 'active' | 'retired';
  createdAt: number;
  updatedAt: number;
};

export type WorkoutDayStatus = 'draft' | 'inProgress' | 'completed' | 'skipped';
export type EntryState = 'pending' | 'completed' | 'skipped';

export type WorkoutDay = {
  id: string;
  sequenceId: string;
  sequenceStep: number;
  localDate: string;
  planDay: WorkoutProgramDay;
  selectedPathId: WorkoutPathId;
  status: WorkoutDayStatus;
  dayNote: string;
  skipReason?: string;
  startedAt?: number;
  timerStartedAt?: number;
  elapsedSeconds: number;
  mainFinished: boolean;
  snackFinished: boolean;
  completedAt?: number;
  advanced: boolean;
  createdAt: number;
  updatedAt: number;
};

export type WorkoutItem = {
  id: string;
  dayId: string;
  sourceItemId?: string;
  exerciseId: string;
  name: string;
  modality: ExerciseModality;
  loadSupport: LoadSupport;
  unilateral?: boolean;
  sections: Partial<Record<WorkoutPathId, WorkoutSection>>;
  origin: 'planned' | 'officialExtra' | 'personalExtra';
  prescriptions: Partial<Record<WorkoutPathId, WorkoutPrescription>>;
  state: EntryState;
  note: string;
  createdAt: number;
  updatedAt: number;
};

export type WorkoutSet = {
  id: string;
  dayId: string;
  itemId: string;
  order: number;
  state: EntryState;
  reps?: number;
  durationSeconds?: number;
  load?: number;
  loadUnit: LoadUnit;
  loadMode: 'external' | 'added' | 'assisted';
  createdAt: number;
  updatedAt: number;
};

export type PersonalExercise = {
  id: string;
  name: string;
  modality: ExerciseModality;
  loadSupport: LoadSupport;
  unilateral?: boolean;
  createdAt: number;
  updatedAt: number;
};

export type WorkoutState = {
  schemaVersion: 1;
  settings: { loadUnit: LoadUnit };
  activeSequenceId?: string;
  currentDayId?: string;
  sequencesById: Record<string, WorkoutSequence>;
  daysById: Record<string, WorkoutDay>;
  itemsById: Record<string, WorkoutItem>;
  setsById: Record<string, WorkoutSet>;
  personalExercisesById: Record<string, PersonalExercise>;
};

export type WorkoutEnvironment = {
  localDate: string;
  now: number;
  createId: () => string;
};

export type WorkoutCommand =
  | { type: 'startSequence'; program: WorkoutProgram; startingPosition: number }
  | { type: 'selectPath'; pathId: WorkoutPathId }
  | { type: 'updateSettings'; loadUnit: LoadUnit }
  | { type: 'updateDayNote'; note: string }
  | { type: 'startTimer' }
  | { type: 'stopTimer' }
  | { type: 'setElapsedSeconds'; elapsedSeconds: number }
  | { type: 'finishSection'; section: WorkoutSection }
  | { type: 'updateItem'; itemId: string; updates: Partial<Pick<WorkoutItem, 'state' | 'note'>> }
  | { type: 'updateSet'; setId: string; updates: Partial<Pick<WorkoutSet, 'state' | 'reps' | 'durationSeconds' | 'load' | 'loadUnit' | 'loadMode'>> }
  | { type: 'addSet'; itemId: string }
  | { type: 'addExercise'; exerciseId?: string; personal: Pick<PersonalExercise, 'name' | 'modality' | 'loadSupport' | 'unilateral'>; section: WorkoutSection }
  | { type: 'finishDay' }
  | { type: 'skipDay'; reason?: string }
  | { type: 'deleteDay'; dayId: string };

export function createWorkoutState(): WorkoutState {
  return {
    schemaVersion: 1,
    settings: { loadUnit: 'kg' },
    sequencesById: {},
    daysById: {},
    itemsById: {},
    setsById: {},
    personalExercisesById: {},
  };
}

function currentSequence(state: WorkoutState): WorkoutSequence | undefined {
  return state.activeSequenceId ? state.sequencesById[state.activeSequenceId] : undefined;
}

function currentPosition(sequence: WorkoutSequence): number {
  return (sequence.startingPosition + sequence.completedSteps) % sequence.program.days.length;
}

function markDayInProgress(state: WorkoutState, dayId: string, now: number): WorkoutState {
  const day = state.daysById[dayId];
  if (!day || day.status === 'completed' || day.status === 'skipped') return state;
  return {
    ...state,
    daysById: {
      ...state.daysById,
      [dayId]: { ...day, status: 'inProgress', startedAt: day.startedAt ?? now, updatedAt: now },
    },
  };
}

function createSet(state: WorkoutState, item: WorkoutItem, order: number, env: WorkoutEnvironment): WorkoutSet {
  return {
    id: env.createId(),
    dayId: item.dayId,
    itemId: item.id,
    order,
    state: 'pending',
    loadUnit: state.settings.loadUnit,
    loadMode: item.loadSupport === 'bodyweight' ? 'added' : 'external',
    createdAt: env.now,
    updatedAt: env.now,
  };
}

function materializeDay(state: WorkoutState, pathId: WorkoutPathId, env: WorkoutEnvironment): WorkoutState {
  if (state.currentDayId && state.daysById[state.currentDayId]) {
    const current = state.daysById[state.currentDayId];
    if (current.status === 'completed' || current.status === 'skipped') return state;
    return {
      ...state,
      daysById: {
        ...state.daysById,
        [current.id]: { ...current, selectedPathId: pathId, updatedAt: env.now },
      },
    };
  }

  const sequence = currentSequence(state);
  if (!sequence) throw new Error('Start a workout sequence first');
  if (sequence.lastAdvancedLocalDate === env.localDate) throw new Error('The next plan day opens tomorrow');
  const planDay = sequence.program.days[currentPosition(sequence)];
  const dayId = env.createId();
  const day: WorkoutDay = {
    id: dayId,
    sequenceId: sequence.id,
    sequenceStep: sequence.completedSteps,
    localDate: env.localDate,
    planDay: structuredClone(planDay),
    selectedPathId: pathId,
    status: 'draft',
    dayNote: '',
    elapsedSeconds: 0,
    mainFinished: false,
    snackFinished: false,
    advanced: false,
    createdAt: env.now,
    updatedAt: env.now,
  };
  const itemsById = { ...state.itemsById };
  const setsById = { ...state.setsById };

  for (const planned of planDay.items) {
    const itemId = env.createId();
    const exercise = sequence.program.exercises[planned.exerciseId];
    const sections = Object.fromEntries(Object.entries(planned.prescriptions).map(([id, rx]) => [id, rx!.section])) as WorkoutItem['sections'];
    const item: WorkoutItem = {
      id: itemId,
      dayId,
      sourceItemId: planned.id,
      exerciseId: planned.exerciseId,
      name: exercise.name,
      modality: exercise.modality,
      loadSupport: exercise.loadSupport,
      unilateral: exercise.unilateral,
      sections,
      origin: 'planned',
      prescriptions: structuredClone(planned.prescriptions),
      state: 'pending',
      note: '',
      createdAt: env.now,
      updatedAt: env.now,
    };
    itemsById[itemId] = item;
    const maxSets = Math.max(1, ...Object.values(planned.prescriptions).map((prescription) => (
      prescription?.kind === 'reps' ? prescription.sets : prescription?.kind === 'duration' ? (prescription.sets ?? 1) : 1
    )));
    for (let order = 1; order <= maxSets; order += 1) {
      const row = createSet(state, item, order, env);
      setsById[row.id] = row;
    }
  }

  return {
    ...state,
    currentDayId: dayId,
    daysById: { ...state.daysById, [dayId]: day },
    itemsById,
    setsById,
  };
}

function isRequired(state: WorkoutState, item: WorkoutItem, day: WorkoutDay): boolean {
  const prescription = item.prescriptions[day.selectedPathId];
  if (!prescription) return false;
  if (prescription.required !== undefined) return prescription.required;
  if (prescription.section === 'snack') {
    const expected = day.planDay.paths[day.selectedPathId].snackExpectation === 'expected';
    const started = item.state !== 'pending' || Object.values(state.setsById).some((set) => set.itemId === item.id && set.state !== 'pending');
    return expected || started;
  }
  return true;
}

export function getUnresolvedItems(state: WorkoutState, dayId = state.currentDayId): WorkoutItem[] {
  if (!dayId) return [];
  const day = state.daysById[dayId];
  if (!day) return [];
  return Object.values(state.itemsById).filter((item) => item.dayId === day.id && isRequired(state, item, day) && item.state === 'pending');
}

function advanceDay(state: WorkoutState, day: WorkoutDay, env: WorkoutEnvironment, status: 'completed' | 'skipped', reason?: string): WorkoutState {
  if (day.advanced) return state;
  const sequence = state.sequencesById[day.sequenceId];
  if (!sequence || sequence.completedSteps !== day.sequenceStep) throw new Error('Workout sequence has moved');
  return {
    ...state,
    currentDayId: undefined,
    daysById: {
      ...state.daysById,
      [day.id]: { ...day, status, skipReason: reason, completedAt: env.now, advanced: true, timerStartedAt: undefined, updatedAt: env.now },
    },
    sequencesById: {
      ...state.sequencesById,
      [sequence.id]: {
        ...sequence,
        completedSteps: sequence.completedSteps + 1,
        lastAdvancedLocalDate: env.localDate,
        updatedAt: env.now,
      },
    },
  };
}

export function reduceWorkout(state: WorkoutState, command: WorkoutCommand, env: WorkoutEnvironment): WorkoutState {
  if (command.type === 'startSequence') {
    if (!Number.isInteger(command.startingPosition) || command.startingPosition < 0 || command.startingPosition >= command.program.days.length) {
      throw new Error('Starting position is outside the workout program');
    }
    const id = env.createId();
    const sequencesById = { ...state.sequencesById };
    for (const existing of Object.values(sequencesById)) {
      if (existing.status === 'active') sequencesById[existing.id] = { ...existing, status: 'retired', updatedAt: env.now };
    }
    sequencesById[id] = {
      id,
      program: structuredClone(command.program),
      startingPosition: command.startingPosition,
      completedSteps: 0,
      status: 'active',
      createdAt: env.now,
      updatedAt: env.now,
    };
    return { ...state, activeSequenceId: id, currentDayId: undefined, sequencesById };
  }

  if (command.type === 'selectPath') return materializeDay(state, command.pathId, env);
  if (command.type === 'updateSettings') return { ...state, settings: { loadUnit: command.loadUnit } };

  if (command.type === 'deleteDay') {
    const day = state.daysById[command.dayId];
    if (!day) return state;
    const itemIds = new Set(Object.values(state.itemsById).filter((item) => item.dayId === day.id).map((item) => item.id));
    return {
      ...state,
      currentDayId: state.currentDayId === day.id ? undefined : state.currentDayId,
      daysById: Object.fromEntries(Object.entries(state.daysById).filter(([id]) => id !== day.id)),
      itemsById: Object.fromEntries(Object.entries(state.itemsById).filter(([, item]) => item.dayId !== day.id)),
      setsById: Object.fromEntries(Object.entries(state.setsById).filter(([, set]) => !itemIds.has(set.itemId))),
    };
  }

  if (!state.currentDayId) {
    if (command.type === 'skipDay') {
      const started = materializeDay(state, 'full', env);
      return reduceWorkout(started, command, env);
    }
    return state;
  }
  const day = state.daysById[state.currentDayId];
  if (!day) return state;

  if (command.type === 'updateDayNote') {
    return { ...state, daysById: { ...state.daysById, [day.id]: { ...day, dayNote: command.note, updatedAt: env.now } } };
  }
  if (command.type === 'startTimer') {
    if (day.timerStartedAt) return state;
    return { ...markDayInProgress(state, day.id, env.now), daysById: { ...state.daysById, [day.id]: { ...day, status: 'inProgress', startedAt: day.startedAt ?? env.now, timerStartedAt: env.now, updatedAt: env.now } } };
  }
  if (command.type === 'stopTimer') {
    if (!day.timerStartedAt) return state;
    const elapsedSeconds = day.elapsedSeconds + Math.max(0, Math.round((env.now - day.timerStartedAt) / 1000));
    return { ...state, daysById: { ...state.daysById, [day.id]: { ...day, elapsedSeconds, timerStartedAt: undefined, updatedAt: env.now } } };
  }
  if (command.type === 'setElapsedSeconds') {
    return { ...state, daysById: { ...state.daysById, [day.id]: { ...day, elapsedSeconds: Math.max(0, command.elapsedSeconds), timerStartedAt: undefined, updatedAt: env.now } } };
  }
  if (command.type === 'finishSection') {
    return { ...state, daysById: { ...state.daysById, [day.id]: { ...day, mainFinished: command.section === 'main' ? true : day.mainFinished, snackFinished: command.section === 'snack' ? true : day.snackFinished, updatedAt: env.now } } };
  }
  if (command.type === 'updateItem') {
    const existing = state.itemsById[command.itemId];
    if (!existing) throw new Error('Workout item not found');
    const next = markDayInProgress(state, existing.dayId, env.now);
    return { ...next, itemsById: { ...next.itemsById, [existing.id]: { ...existing, ...command.updates, updatedAt: env.now } } };
  }
  if (command.type === 'updateSet') {
    const existing = state.setsById[command.setId];
    if (!existing) throw new Error('Workout set not found');
    const next = markDayInProgress(state, existing.dayId, env.now);
    return { ...next, setsById: { ...next.setsById, [existing.id]: { ...existing, ...command.updates, updatedAt: env.now } } };
  }
  if (command.type === 'addSet') {
    const item = state.itemsById[command.itemId];
    if (!item) throw new Error('Workout item not found');
    const order = Math.max(0, ...Object.values(state.setsById).filter((set) => set.itemId === item.id).map((set) => set.order)) + 1;
    const row = createSet(state, item, order, env);
    return { ...markDayInProgress(state, day.id, env.now), setsById: { ...state.setsById, [row.id]: row } };
  }
  if (command.type === 'addExercise') {
    const personalId = command.exerciseId ?? env.createId();
    const itemId = env.createId();
    const item: WorkoutItem = {
      id: itemId,
      dayId: day.id,
      exerciseId: personalId,
      name: command.personal.name,
      modality: command.personal.modality,
      loadSupport: command.personal.loadSupport,
      unilateral: command.personal.unilateral,
      sections: { [day.selectedPathId]: command.section },
      origin: command.exerciseId ? 'officialExtra' : 'personalExtra',
      prescriptions: {},
      state: 'pending',
      note: '',
      createdAt: env.now,
      updatedAt: env.now,
    };
    const row = createSet(state, item, 1, env);
    const personalExercisesById = command.exerciseId ? state.personalExercisesById : {
      ...state.personalExercisesById,
      [personalId]: { id: personalId, ...command.personal, createdAt: env.now, updatedAt: env.now },
    };
    return {
      ...markDayInProgress(state, day.id, env.now),
      itemsById: { ...state.itemsById, [itemId]: item },
      setsById: { ...state.setsById, [row.id]: row },
      personalExercisesById,
    };
  }
  if (command.type === 'finishDay') {
    const unresolved = getUnresolvedItems(state, day.id);
    if (unresolved.length > 0) throw new Error(`${unresolved.length} unresolved workout items remain`);
    return advanceDay(state, day, env, 'completed');
  }
  return advanceDay(state, day, env, 'skipped', command.reason?.trim() || undefined);
}

export function getCurrentPlanDay(state: WorkoutState): WorkoutProgramDay | undefined {
  const sequence = currentSequence(state);
  return sequence?.program.days[currentPosition(sequence)];
}

export function getDayItems(state: WorkoutState, dayId: string): WorkoutItem[] {
  return Object.values(state.itemsById).filter((item) => item.dayId === dayId).sort((a, b) => a.createdAt - b.createdAt);
}

export function getItemSets(state: WorkoutState, itemId: string): WorkoutSet[] {
  return Object.values(state.setsById).filter((set) => set.itemId === itemId).sort((a, b) => a.order - b.order);
}
