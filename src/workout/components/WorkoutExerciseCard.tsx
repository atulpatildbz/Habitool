import { Check, SkipForward } from 'lucide-react';
import { useWorkout } from '../data/WorkoutContext';
import { WorkoutItem, WorkoutSet } from '../model/workoutReducer';
import { WorkoutPathId } from '../model/types';
import { WorkoutSetEditor } from './WorkoutSetEditor';

export function WorkoutExerciseCard({ item, sets, pathId }: { item: WorkoutItem; sets: WorkoutSet[]; pathId: WorkoutPathId }) {
  const { dispatch, priorPerformance } = useWorkout();
  const prescription = item.prescriptions[pathId];
  const prior = priorPerformance[item.exerciseId];
  const priorSummary = prior?.sets
    .filter((set) => set.state === 'completed')
    .map((set) => item.modality === 'duration'
      ? `${set.durationSeconds ?? 0}s`
      : `${set.reps ?? 0}${set.load !== undefined ? ` @ ${set.load}${set.loadUnit}` : ''}`)
    .join(', ');
  return <article className="space-y-3 rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
    <div className="flex items-start justify-between gap-3"><div><h3 className="font-semibold">{item.name}</h3><p className="mt-1 text-xs text-zinc-500">{prescription?.sourceText ?? 'Extra work'}{item.unilateral ? ' · one value per side' : ''}</p>{prior && <p className="mt-1 text-xs text-zinc-400">Previous · {prior.localDate}{priorSummary ? ` · ${priorSummary}` : ''}</p>}</div><span className="rounded-full bg-zinc-100 px-2 py-1 text-[11px] capitalize text-zinc-500 dark:bg-zinc-800">{item.state}</span></div>
    <WorkoutSetEditor item={item} sets={sets} />
    <input aria-label={`${item.name} note`} placeholder="Exercise note" value={item.note} onChange={(e) => dispatch({ type: 'updateItem', itemId: item.id, updates: { note: e.target.value } })} className="w-full rounded-lg border border-zinc-200 bg-transparent px-3 py-2 text-sm dark:border-zinc-700" />
    <div className="flex gap-2"><button type="button" onClick={() => dispatch({ type: 'updateItem', itemId: item.id, updates: { state: 'completed' } })} className="inline-flex items-center gap-1 rounded-lg bg-zinc-900 px-3 py-2 text-xs font-semibold text-white dark:bg-zinc-100 dark:text-zinc-900"><Check size={14} /> Complete</button><button type="button" onClick={() => dispatch({ type: 'updateItem', itemId: item.id, updates: { state: 'skipped' } })} className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 px-3 py-2 text-xs font-semibold dark:border-zinc-700"><SkipForward size={14} /> Skip</button></div>
  </article>;
}
