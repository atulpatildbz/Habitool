import { Plus } from 'lucide-react';
import { useWorkout } from '../data/WorkoutContext';
import { WorkoutItem, WorkoutSet } from '../model/workoutReducer';

export function WorkoutSetEditor({ item, sets }: { item: WorkoutItem; sets: WorkoutSet[] }) {
  const { dispatch } = useWorkout();
  return <div className="space-y-2">
    {sets.map((set) => <div key={set.id} className="grid grid-cols-[2rem_1fr_1fr_1fr_auto] items-center gap-2 text-sm">
      <span className="text-zinc-400">{set.order}</span>
      {item.modality === 'duration' ? <input aria-label={`${item.name} set ${set.order} seconds`} type="number" min="0" placeholder="seconds" value={set.durationSeconds ?? ''} onChange={(e) => dispatch({ type: 'updateSet', setId: set.id, updates: { durationSeconds: e.target.value ? Number(e.target.value) : undefined, state: e.target.value ? 'completed' : 'pending' } })} className="col-span-3 rounded-lg border border-zinc-200 bg-transparent px-2 py-2 dark:border-zinc-700" /> : <>
        <input aria-label={`${item.name} set ${set.order} reps`} type="number" min="0" placeholder={item.unilateral ? 'reps/side' : 'reps'} value={set.reps ?? ''} onChange={(e) => dispatch({ type: 'updateSet', setId: set.id, updates: { reps: e.target.value ? Number(e.target.value) : undefined, state: e.target.value ? 'completed' : 'pending' } })} className="rounded-lg border border-zinc-200 bg-transparent px-2 py-2 dark:border-zinc-700" />
        {item.loadSupport === 'bodyweight' ? <select aria-label={`${item.name} set ${set.order} load mode`} value={set.loadMode} onChange={(e) => dispatch({ type: 'updateSet', setId: set.id, updates: { loadMode: e.target.value as WorkoutSet['loadMode'] } })} className="rounded-lg border border-zinc-200 bg-transparent px-2 py-2 text-xs dark:border-zinc-700"><option value="added">Added</option><option value="assisted">Assisted</option></select> : <input aria-label={`${item.name} set ${set.order} load`} type="number" min="0" step="0.5" placeholder="load" value={set.load ?? ''} onChange={(e) => dispatch({ type: 'updateSet', setId: set.id, updates: { load: e.target.value ? Number(e.target.value) : undefined } })} className="rounded-lg border border-zinc-200 bg-transparent px-2 py-2 dark:border-zinc-700" />}
        {item.loadSupport === 'bodyweight' ? <input aria-label={`${item.name} set ${set.order} load`} type="number" min="0" step="0.5" placeholder="load" value={set.load ?? ''} onChange={(e) => dispatch({ type: 'updateSet', setId: set.id, updates: { load: e.target.value ? Number(e.target.value) : undefined } })} className="rounded-lg border border-zinc-200 bg-transparent px-2 py-2 dark:border-zinc-700" /> : <span className="text-xs text-zinc-500">{set.loadUnit}{item.loadSupport === 'dumbbell' ? '/DB' : ''}</span>}
      </>}
      <button type="button" onClick={() => dispatch({ type: 'updateSet', setId: set.id, updates: { state: set.state === 'skipped' ? 'pending' : 'skipped' } })} className="text-xs text-zinc-500">{set.state === 'skipped' ? 'Undo' : 'Skip'}</button>
    </div>)}
    <button type="button" onClick={() => dispatch({ type: 'addSet', itemId: item.id })} className="inline-flex items-center gap-1 text-xs font-medium text-zinc-600 dark:text-zinc-300"><Plus size={14} /> Add set</button>
  </div>;
}
