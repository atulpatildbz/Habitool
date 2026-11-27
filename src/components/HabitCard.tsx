import { memo, useCallback, useMemo, useState } from 'react';
import { Trash2, Check, Flame, Pencil, EllipsisVertical, icons } from 'lucide-react';
import { format } from 'date-fns';
import { cn } from '../lib/utils';
import { calculateStreaks } from '../lib/streaks';
import { Habit, HabitLog } from '../hooks/useHabits';
import { ContributionGraph } from './ContributionGraph';
import { RecentDaysGraph } from './RecentDaysGraph';
import { CalendarView } from './CalendarView';
import { HabitStats } from './HabitStats';
import { Dialog, DialogContent, DialogTrigger, DialogTitle } from './ui/dialog';
import { Popover, PopoverContent, PopoverTrigger } from './ui/popover';

export type RecentDayOption = 2 | 3 | 4 | 5 | 6 | 7;
export type GraphViewMode = 'year' | 'recent';

const hexToRgba = (hex: string, alpha: number) => {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
};

interface HabitCardProps {
  habit: Habit;
  logs: HabitLog[string];
  graphViewMode: GraphViewMode;
  recentDays: RecentDayOption;
  toggleHabitDate: (habitId: string, date: Date, target?: number) => void;
  updateHabitDate: (habitId: string, date: Date, value: number) => void;
  onEdit: (habit: Habit) => void;
  onDelete: (habitId: string) => void;
}

/**
 * One habit row. Memoized: with stable callbacks and per-habit log identity, a tap
 * re-renders only the card whose data changed instead of every year graph.
 */
export const HabitCard = memo(function HabitCard({
  habit,
  logs,
  graphViewMode,
  recentDays,
  toggleHabitDate,
  updateHabitDate,
  onEdit,
  onDelete,
}: HabitCardProps) {
  const [dialogMonth, setDialogMonth] = useState(() => new Date());
  const habitTarget = habit.target || 1;
  const todayVal = logs[format(new Date(), 'yyyy-MM-dd')] || 0;
  const isCompletedToday = todayVal >= habitTarget;
  const streaks = useMemo(() => calculateStreaks(logs, habitTarget), [logs, habitTarget]);
  const IconComponent = icons[habit.icon as keyof typeof icons] || icons.Activity;

  const onToggleDate = useCallback(
    (date: Date) => toggleHabitDate(habit.id, date, habitTarget),
    [toggleHabitDate, habit.id, habitTarget],
  );
  const onUpdateDate = useCallback(
    (date: Date, value: number) => updateHabitDate(habit.id, date, value),
    [updateHabitDate, habit.id],
  );

  return (
    <Dialog onOpenChange={(open) => { if (open) setDialogMonth(new Date()); }}>
      <DialogTrigger asChild>
        <div 
          className="bg-white dark:bg-zinc-900 rounded-xl border border-zinc-200 dark:border-zinc-800 p-4 sm:p-6 shadow-sm overflow-hidden cursor-pointer transition-colors hover:border-zinc-300 dark:hover:border-zinc-700"
        >
          <div
            className={cn(
              "flex items-center justify-between gap-2 sm:gap-4",
              graphViewMode === 'recent' ? "mb-3 sm:mb-4" : "mb-4 sm:mb-6"
            )}
          >
            <div className="flex items-center gap-3 sm:gap-4 min-w-0 flex-1">
              <div 
                className="w-10 h-10 sm:w-12 sm:h-12 rounded-xl sm:rounded-2xl shrink-0 flex items-center justify-center" 
                style={{ 
                  backgroundColor: hexToRgba(habit.color, 0.15),
                  color: habit.color 
                }}
              >
                <IconComponent className="w-5 h-5 sm:w-6 sm:h-6" />
              </div>
              <div className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-3 min-w-0">
                <h2 className="text-lg sm:text-xl font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                  {habit.name}
                </h2>
                <div className="flex items-center gap-1.5 text-xs sm:text-sm text-zinc-500 bg-zinc-100 dark:bg-zinc-800 px-2 py-1 rounded-md shrink-0 w-fit">
                  <Flame size={14} className={streaks.current > 0 ? "text-orange-500" : "text-zinc-400"} />
                  <span className={streaks.current > 0 ? "text-orange-600 dark:text-orange-400 font-medium" : ""}>
                    {streaks.current} {habit.streakGoal ? `/ ${habit.streakGoal}` : ''}
                  </span>
                </div>
              </div>
            </div>
            <div className="flex items-center gap-1 sm:gap-2 shrink-0" onClick={(e) => { e.stopPropagation(); e.preventDefault(); }}>
              {habitTarget > 1 ? (
                <div className="flex items-center gap-2">
                  <div className="flex items-center gap-0.5 text-sm" onClick={(e) => e.stopPropagation()}>
                    <input
                      type="number"
                      min="0"
                      value={todayVal || ''}
                      placeholder="0"
                      onChange={(e) => onUpdateDate(new Date(), Number(e.target.value))}
                      onClick={(e) => e.stopPropagation()}
                      aria-label={`${habit.name} progress for today`}
                      className="w-8 text-center font-medium text-zinc-700 dark:text-zinc-300 bg-transparent border-b border-zinc-300 dark:border-zinc-600 focus:outline-none focus:border-zinc-900 dark:focus:border-zinc-100 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                    />
                    <span className="text-zinc-400 dark:text-zinc-500">/{habitTarget}</span>
                  </div>
                  <button
                    onClick={(e) => { e.stopPropagation(); e.preventDefault(); onToggleDate(new Date()); }}
                    aria-label={`Mark ${habit.name} complete for today`}
                    className={cn(
                      "flex items-center justify-center p-2 rounded-lg text-sm font-medium transition-colors",
                      isCompletedToday
                        ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900"
                        : "bg-zinc-100 text-zinc-600 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-400 dark:hover:bg-zinc-700"
                    )}
                  >
                    <Check size={18} className={cn(isCompletedToday ? "opacity-100" : "opacity-40")} />
                  </button>
                </div>
              ) : (
                <button
                  onClick={(e) => { e.stopPropagation(); e.preventDefault(); onToggleDate(new Date()); }}
                  aria-label={`Toggle ${habit.name} for today`}
                  className={cn(
                    "flex items-center justify-center gap-2 p-2 sm:px-3 sm:py-1.5 rounded-lg text-sm font-medium transition-colors",
                    isCompletedToday
                      ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900"
                      : "bg-zinc-100 text-zinc-600 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-400 dark:hover:bg-zinc-700"
                  )}
                >
                  <Check size={18} className={cn(isCompletedToday ? "opacity-100" : "opacity-40")} />
                </button>
              )}
              
              {/* More menu */}
              <Popover>
                <PopoverTrigger asChild>
                  <button
                    aria-label={`More options for ${habit.name}`}
                    className="p-2 text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-lg transition-colors shrink-0"
                  >
                    <EllipsisVertical size={18} />
                  </button>
                </PopoverTrigger>
                <PopoverContent align="end" className="w-40 p-1">
                  <button
                    onClick={(e) => { e.stopPropagation(); e.preventDefault(); onEdit(habit); }}
                    className="w-full flex items-center gap-2 px-3 py-2 text-sm text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-md transition-colors"
                  >
                    <Pencil size={16} />
                    Edit
                  </button>
                  <button
                    onClick={(e) => { e.stopPropagation(); e.preventDefault(); onDelete(habit.id); }}
                    className="w-full flex items-center gap-2 px-3 py-2 text-sm text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 rounded-md transition-colors"
                  >
                    <Trash2 size={16} />
                    Delete
                  </button>
                </PopoverContent>
              </Popover>
            </div>
          </div>
          
          <div onClick={(e) => { e.stopPropagation(); e.preventDefault(); }}>
            {graphViewMode === 'year' ? (
              <ContributionGraph
                habit={habit}
                logs={logs}
                onToggleDate={onToggleDate}
              />
            ) : (
              <RecentDaysGraph
                habit={habit}
                logs={logs}
                days={recentDays}
                onToggleDate={onToggleDate}
              />
            )}
          </div>
        </div>
      </DialogTrigger>
      <DialogContent className="w-[95vw] max-w-sm p-6 rounded-2xl max-h-[90vh] overflow-y-auto">
        <DialogTitle className="sr-only">Track {habit.name}</DialogTitle>
        <CalendarView
          habit={habit}
          logs={logs}
          onToggleDate={onToggleDate}
          onUpdateDate={onUpdateDate}
          currentMonth={dialogMonth}
          onMonthChange={setDialogMonth}
        />
        <HabitStats habit={habit} logs={logs} selectedMonth={dialogMonth} />
      </DialogContent>
    </Dialog>
  );
});
