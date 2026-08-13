import { eachDayOfInterval, endOfMonth, format, startOfMonth } from 'date-fns';
import { parseLocalDate } from '../model/date';
import { WorkoutDay } from '../model/workoutReducer';

export function WorkoutCalendar({ month, days, onSelect }: { month: Date; days: WorkoutDay[]; onSelect: (dayId: string) => void }) {
  const byDate = new Map(days.map((day) => [day.localDate, day]));
  return <div className="grid grid-cols-7 gap-1" aria-label={`Workout calendar for ${format(month, 'MMMM yyyy')}`}>{eachDayOfInterval({ start: startOfMonth(month), end: endOfMonth(month) }).map((date) => { const key = format(date, 'yyyy-MM-dd'); const day = byDate.get(key); const label = day ? `${format(parseLocalDate(key), 'MMMM d, yyyy')}: ${day.planDay.name}, ${day.selectedPathId}, ${day.status}` : format(date, 'MMMM d, yyyy'); return <button key={key} type="button" aria-label={label} onClick={() => day && onSelect(day.id)} className={`aspect-square rounded-lg border text-xs ${day ? 'border-zinc-700 bg-zinc-800 font-semibold text-white dark:border-zinc-200 dark:bg-zinc-100 dark:text-zinc-900' : 'border-zinc-200 text-zinc-400 dark:border-zinc-800'}`}>{format(date, 'd')}</button>; })}</div>;
}
