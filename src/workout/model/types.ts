export type WorkoutPathId = 'full' | 'short' | 'snacks';
export type LoadUnit = 'kg' | 'lb';
export type ExerciseModality = 'reps' | 'duration' | 'completion';
export type LoadSupport = 'dumbbell' | 'bodyweight' | 'none';
export type WorkoutSection = 'main' | 'snack';

export type WorkoutExerciseDefinition = {
  id: string;
  name: string;
  modality: ExerciseModality;
  loadSupport: LoadSupport;
  unilateral?: boolean;
  instructions?: string;
};

type PrescriptionBase = {
  sourceText: string;
  section: WorkoutSection;
  required?: boolean;
};

export type RepPrescription = PrescriptionBase & {
  kind: 'reps';
  sets: number;
  repMin?: number;
  repMax?: number;
};

export type DurationPrescription = PrescriptionBase & {
  kind: 'duration';
  sets?: number;
  durationMin: number;
  durationMax?: number;
};

export type CompletionPrescription = PrescriptionBase & {
  kind: 'completion';
};

export type WorkoutPrescription = RepPrescription | DurationPrescription | CompletionPrescription;

export type WorkoutProgramItem = {
  id: string;
  exerciseId: string;
  prescriptions: Partial<Record<WorkoutPathId, WorkoutPrescription>>;
};

export type WorkoutPathDefinition = {
  label: string;
  estimatedMinutes?: [number, number];
  snackExpectation: 'optional' | 'expected' | 'none';
};

export type WorkoutProgramDay = {
  id: string;
  sequence: number;
  name: string;
  originalWeekday: string;
  guidance: string;
  items: WorkoutProgramItem[];
  paths: Record<WorkoutPathId, WorkoutPathDefinition>;
};

export type WorkoutProgram = {
  schemaVersion: 1;
  programId: string;
  programVersion: string;
  programName: string;
  source: string;
  warmup: string;
  globalRules: string[];
  exercises: Record<string, WorkoutExerciseDefinition>;
  days: WorkoutProgramDay[];
};
