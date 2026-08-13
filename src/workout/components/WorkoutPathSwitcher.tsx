import { cn } from '../../lib/utils';
import { WorkoutPathId, WorkoutProgramDay } from '../model/types';

export function WorkoutPathSwitcher({ day, value, onChange }: { day: WorkoutProgramDay; value?: WorkoutPathId; onChange: (path: WorkoutPathId) => void }) {
  return <div aria-label="Workout path" className="grid grid-cols-3 gap-1 rounded-xl bg-zinc-100 p-1 dark:bg-zinc-800">
    {(['full', 'short', 'snacks'] as const).map((id) => <button key={id} type="button" onClick={() => onChange(id)} className={cn('rounded-lg px-2 py-2 text-xs font-semibold sm:text-sm', value === id ? 'bg-white shadow-sm dark:bg-zinc-900' : 'text-zinc-500')} aria-pressed={value === id}>{id === 'full' ? 'Full' : id === 'short' ? '20 min' : 'Snacks-only'}</button>)}
  </div>;
}
