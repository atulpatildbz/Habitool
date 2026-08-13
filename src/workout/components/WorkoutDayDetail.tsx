import { useWorkout } from '../data/WorkoutContext';

export function WorkoutDayDetail({ dayId, onClose }: { dayId: string; onClose: () => void }) {
  const { dayDetail, dispatch } = useWorkout();
  const { day, items, sets } = dayDetail(dayId);
  if (!day) return null;
  return <section className="space-y-3 rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900"><div className="flex justify-between gap-2"><div><h3 className="font-semibold">{day.planDay.name}</h3><p className="text-xs text-zinc-500">{day.localDate} · {day.selectedPathId} · {day.status}</p></div><button onClick={onClose} className="text-sm">Close</button></div><p className="text-sm">{day.dayNote || 'No day note.'}</p><ul className="space-y-1 text-sm">{items.map((item) => <li key={item.id}>{item.name}: {sets.filter((set) => set.itemId === item.id && set.state === 'completed').length} completed sets · {item.state}</li>)}</ul><button onClick={() => { if (window.confirm('Delete this workout day? Sequence progress will not rewind.')) { dispatch({ type: 'deleteDay', dayId }); onClose(); } }} className="text-sm font-medium text-red-600">Delete day</button></section>;
}
