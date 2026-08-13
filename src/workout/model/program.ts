import { currentWorkoutProgramSource } from '../programs/catalog';
import {
  ExerciseModality,
  LoadSupport,
  WorkoutPathId,
  WorkoutPrescription,
  WorkoutProgram,
  WorkoutProgramDay,
  WorkoutProgramItem,
} from './types';

const PATH_IDS: WorkoutPathId[] = ['full', 'short', 'snacks'];
const MODALITIES: ExerciseModality[] = ['reps', 'duration', 'completion'];
const LOAD_SUPPORT: LoadSupport[] = ['dumbbell', 'bodyweight', 'none'];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function requiredString(value: unknown, path: string): string {
  if (typeof value !== 'string' || value.trim() === '') throw new Error(`${path} must be a non-empty string`);
  return value;
}

function positiveNumber(value: unknown, path: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) throw new Error(`${path} must be positive`);
  return value;
}

function parsePrescription(value: unknown, path: string): WorkoutPrescription {
  if (!isRecord(value)) throw new Error(`${path} must be an object`);
  const kind = requiredString(value.kind, `${path}.kind`);
  const sourceText = requiredString(value.sourceText, `${path}.sourceText`);
  const section = value.section === 'main' || value.section === 'snack' ? value.section : (() => { throw new Error(`${path}.section is invalid`); })();
  const required = value.required === undefined ? undefined : value.required === true ? true : value.required === false ? false : (() => { throw new Error(`${path}.required must be boolean`); })();

  if (kind === 'reps') {
    const sets = positiveNumber(value.sets, `${path}.sets`);
    const repMin = value.repMin === undefined ? undefined : positiveNumber(value.repMin, `${path}.repMin`);
    const repMax = value.repMax === undefined ? undefined : positiveNumber(value.repMax, `${path}.repMax`);
    if (repMin !== undefined && repMax !== undefined && repMin > repMax) throw new Error(`${path} has an invalid rep range`);
    return { kind, sets, repMin, repMax, sourceText, section, required };
  }

  if (kind === 'duration') {
    const sets = value.sets === undefined ? undefined : positiveNumber(value.sets, `${path}.sets`);
    const durationMin = positiveNumber(value.durationMin, `${path}.durationMin`);
    const durationMax = value.durationMax === undefined ? undefined : positiveNumber(value.durationMax, `${path}.durationMax`);
    if (durationMax !== undefined && durationMin > durationMax) throw new Error(`${path} has an invalid duration range`);
    return { kind, sets, durationMin, durationMax, sourceText, section, required };
  }

  if (kind === 'completion') return { kind, sourceText, section, required };
  throw new Error(`${path}.kind is unsupported`);
}

function parseItem(value: unknown, path: string): WorkoutProgramItem {
  if (!isRecord(value)) throw new Error(`${path} must be an object`);
  const prescriptionsRaw = value.prescriptions;
  if (!isRecord(prescriptionsRaw)) throw new Error(`${path}.prescriptions must be an object`);
  const prescriptions: WorkoutProgramItem['prescriptions'] = {};
  for (const pathId of PATH_IDS) {
    if (prescriptionsRaw[pathId] !== undefined) prescriptions[pathId] = parsePrescription(prescriptionsRaw[pathId], `${path}.prescriptions.${pathId}`);
  }
  if (Object.keys(prescriptions).length === 0) throw new Error(`${path} must belong to a path`);

  return {
    id: requiredString(value.id, `${path}.id`),
    exerciseId: requiredString(value.exerciseId, `${path}.exerciseId`),
    prescriptions,
  };
}

function parseDay(value: unknown, path: string): WorkoutProgramDay {
  if (!isRecord(value)) throw new Error(`${path} must be an object`);
  if (!Number.isInteger(value.sequence) || (value.sequence as number) < 0 || (value.sequence as number) > 6) {
    throw new Error(`${path}.sequence must be between 0 and 6`);
  }
  if (!isRecord(value.paths)) throw new Error(`${path}.paths must be an object`);

  const paths = {} as WorkoutProgramDay['paths'];
  for (const pathId of PATH_IDS) {
    const rawPath = value.paths[pathId];
    if (!isRecord(rawPath)) throw new Error(`${path}.paths.${pathId} is required`);
    const estimatedRaw = rawPath.estimatedMinutes;
    let estimatedMinutes: [number, number] | undefined;
    if (estimatedRaw !== undefined) {
      if (!Array.isArray(estimatedRaw) || estimatedRaw.length !== 2) throw new Error(`${path}.paths.${pathId}.estimatedMinutes is invalid`);
      estimatedMinutes = [
        positiveNumber(estimatedRaw[0], `${path}.paths.${pathId}.estimatedMinutes[0]`),
        positiveNumber(estimatedRaw[1], `${path}.paths.${pathId}.estimatedMinutes[1]`),
      ];
    }
    const snackExpectation = rawPath.snackExpectation;
    if (snackExpectation !== 'optional' && snackExpectation !== 'expected' && snackExpectation !== 'none') {
      throw new Error(`${path}.paths.${pathId}.snackExpectation is invalid`);
    }
    paths[pathId] = {
      label: requiredString(rawPath.label, `${path}.paths.${pathId}.label`),
      estimatedMinutes,
      snackExpectation,
    };
  }

  if (!Array.isArray(value.items)) throw new Error(`${path}.items must be an array`);
  return {
    id: requiredString(value.id, `${path}.id`),
    sequence: value.sequence as number,
    name: requiredString(value.name, `${path}.name`),
    originalWeekday: requiredString(value.originalWeekday, `${path}.originalWeekday`),
    guidance: requiredString(value.guidance, `${path}.guidance`),
    paths,
    items: value.items.map((item, index) => parseItem(item, `${path}.items[${index}]`)),
  };
}

export function parseWorkoutProgram(value: unknown): WorkoutProgram {
  if (!isRecord(value)) throw new Error('Workout program must be an object');
  if (value.schemaVersion !== 1) throw new Error('Unsupported workout program schema version');
  if (!isRecord(value.exercises)) throw new Error('exercises must be an object');

  const exercises: WorkoutProgram['exercises'] = {};
  for (const [key, raw] of Object.entries(value.exercises)) {
    if (!isRecord(raw)) throw new Error(`exercises.${key} must be an object`);
    const modality = raw.modality;
    const loadSupport = raw.loadSupport;
    if (!MODALITIES.includes(modality as ExerciseModality)) throw new Error(`exercises.${key}.modality is invalid`);
    if (!LOAD_SUPPORT.includes(loadSupport as LoadSupport)) throw new Error(`exercises.${key}.loadSupport is invalid`);
    const id = requiredString(raw.id, `exercises.${key}.id`);
    if (id !== key) throw new Error(`exercises.${key}.id must match its key`);
    exercises[key] = {
      id,
      name: requiredString(raw.name, `exercises.${key}.name`),
      modality: modality as ExerciseModality,
      loadSupport: loadSupport as LoadSupport,
      unilateral: raw.unilateral === true ? true : undefined,
      instructions: raw.instructions === undefined ? undefined : requiredString(raw.instructions, `exercises.${key}.instructions`),
    };
  }

  if (!Array.isArray(value.days) || value.days.length !== 7) throw new Error('Workout program must contain exactly seven days');
  const days = value.days.map((day, index) => parseDay(day, `days[${index}]`));
  const ids = new Set<string>();
  const sequences = new Set<number>();
  for (const day of days) {
    if (ids.has(day.id)) throw new Error(`Duplicate day id ${day.id}`);
    ids.add(day.id);
    if (sequences.has(day.sequence)) throw new Error(`Duplicate day sequence ${day.sequence}`);
    sequences.add(day.sequence);
    for (const item of day.items) {
      if (ids.has(item.id)) throw new Error(`Duplicate item id ${item.id}`);
      ids.add(item.id);
      const exercise = exercises[item.exerciseId];
      if (!exercise) throw new Error(`Item ${item.id} references unknown exercise ${item.exerciseId}`);
      for (const prescription of Object.values(item.prescriptions)) {
        if (!prescription) continue;
        if (exercise.modality === 'duration' && prescription.kind !== 'duration' && prescription.kind !== 'completion') {
          throw new Error(`Item ${item.id} must use duration`);
        }
      }
    }
  }
  if (sequences.size !== 7) throw new Error('Workout program must contain sequences 0 through 6');

  if (!Array.isArray(value.globalRules) || value.globalRules.length === 0) throw new Error('globalRules must be a non-empty array');
  return {
    schemaVersion: 1,
    programId: requiredString(value.programId, 'programId'),
    programVersion: requiredString(value.programVersion, 'programVersion'),
    programName: requiredString(value.programName, 'programName'),
    source: requiredString(value.source, 'source'),
    warmup: requiredString(value.warmup, 'warmup'),
    globalRules: value.globalRules.map((rule, index) => requiredString(rule, `globalRules[${index}]`)),
    exercises,
    days: days.sort((a, b) => a.sequence - b.sequence),
  };
}

let currentProgram: WorkoutProgram | undefined;

export function getCurrentWorkoutProgram(): WorkoutProgram {
  if (!currentProgram) currentProgram = parseWorkoutProgram(JSON.parse(currentWorkoutProgramSource));
  return currentProgram;
}
