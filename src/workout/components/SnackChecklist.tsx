import { useWorkout } from '../data/WorkoutContext';
import { WorkoutItem } from '../model/workoutReducer';

export function SnackChecklist({ items }: { items: WorkoutItem[] }) {
  const { dispatch } = useWorkout();
  return <section className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900"><h2 className="font-semibold">Exercise snacks</h2><div className="mt-3 space-y-2">{items.map((item) => <label key={item.id} className="flex items-center gap-3 text-sm"><input type="checkbox" checked={item.state === 'completed'} onChange={(e) => dispatch({ type: 'updateItem', itemId: item.id, updates: { state: e.target.checked ? 'completed' : 'pending' } })} /><span>{item.name}</span><span className="ml-auto text-xs text-zinc-500">{item.prescriptions[Object.keys(item.sections)[0] as keyof typeof item.prescriptions]?.sourceText}</span></label>)}</div></section>;
}
