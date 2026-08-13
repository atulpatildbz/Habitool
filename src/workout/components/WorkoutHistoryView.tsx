import { useMemo, useState } from 'react';
import { useWorkout } from '../data/WorkoutContext';
import { localDateFromTimestamp } from '../model/date';
import { getWeeklyWorkoutStats } from '../model/historyStats';
import { WorkoutCalendar } from './WorkoutCalendar';
import { WorkoutDayDetail } from './WorkoutDayDetail';

export function WorkoutHistoryView() {
  const { state, history } = useWorkout();
  const [selected, setSelected] = useState<string>();
  const month = useMemo(() => new Date(), []);
  const days = history();
  const stats = getWeeklyWorkoutStats(state, localDateFromTimestamp());
  return <div className="space-y-4"><section className="grid grid-cols-2 gap-2 sm:grid-cols-4" aria-label="Weekly workout totals">{[['Active days', stats.activeDays], ['Completed', stats.completedDays], ['Skipped', stats.skippedDays], ['Completed sets', stats.completedSets]].map(([label, value]) => <div key={label} className="rounded-xl border border-zinc-200 bg-white p-3 dark:border-zinc-800 dark:bg-zinc-900"><div className="text-2xl font-bold">{value}</div><div className="text-xs text-zinc-500">{label}</div></div>)}</section><section className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900"><h2 className="mb-3 font-semibold">This month</h2><WorkoutCalendar month={month} days={days} onSelect={setSelected} /></section>{selected && <WorkoutDayDetail dayId={selected} onClose={() => setSelected(undefined)} />}{days.length === 0 && <p className="text-center text-sm text-zinc-500">Finished and skipped days will appear here.</p>}</div>;
}
