import type { Doc } from './_generated/dataModel';

type WorkoutItemForFinalization = Pick<
  Doc<'workoutItems'>,
  'clientId' | 'state' | 'prescriptions'
>;

type WorkoutSetForFinalization = Pick<
  Doc<'workoutSets'>,
  'itemClientId' | 'state'
>;

type SelectedPath = keyof WorkoutItemForFinalization['prescriptions'];

type PathForFinalization = {
  snackExpectation: 'optional' | 'expected' | 'none';
};

export function getUnresolvedWorkoutItemIds(
  items: WorkoutItemForFinalization[],
  sets: WorkoutSetForFinalization[],
  selectedPathId: SelectedPath,
  path: PathForFinalization,
): string[] {
  const startedItemIds = new Set(
    sets
      .filter((set) => set.state !== 'pending')
      .map((set) => set.itemClientId),
  );

  return items
    .filter((item) => {
      const prescription = item.prescriptions[selectedPathId];
      if (!prescription) return false;

      const required = prescription.required ?? (
        prescription.section === 'main' ||
        path.snackExpectation === 'expected' ||
        startedItemIds.has(item.clientId)
      );

      return required && item.state === 'pending';
    })
    .map((item) => item.clientId);
}
