import { storage } from '../../lib/storage';
import { createWorkoutState, WorkoutState } from '../model/workoutReducer';

export const WORKOUT_STORAGE_KEY = 'habitool:workout:local:v1';

type WorkoutStorageEnvelope = { schemaVersion: 1; state: WorkoutState };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isWorkoutState(value: unknown): value is WorkoutState {
  if (!isRecord(value) || value.schemaVersion !== 1) return false;
  if (!isRecord(value.settings) || (value.settings.loadUnit !== 'kg' && value.settings.loadUnit !== 'lb')) return false;
  return ['sequencesById', 'daysById', 'itemsById', 'setsById', 'personalExercisesById'].every((key) => isRecord(value[key]));
}

export function parseWorkoutStorage(raw: string | null): WorkoutState {
  if (!raw) return createWorkoutState();
  try {
    const envelope: unknown = JSON.parse(raw);
    if (!isRecord(envelope) || envelope.schemaVersion !== 1 || !isWorkoutState(envelope.state)) return createWorkoutState();
    return envelope.state;
  } catch {
    return createWorkoutState();
  }
}

export function loadWorkoutState(): WorkoutState {
  return parseWorkoutStorage(storage.getItem(WORKOUT_STORAGE_KEY));
}

export function saveWorkoutState(state: WorkoutState): void {
  const envelope: WorkoutStorageEnvelope = { schemaVersion: 1, state };
  storage.setItem(WORKOUT_STORAGE_KEY, JSON.stringify(envelope));
}
