import { useHabits, Habit } from '../hooks/useHabits';
import { Plus, ChevronUp } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { preloadIconSet } from '../lib/iconSet';
import { cn } from '../lib/utils';
import { Dialog, DialogContent, DialogTrigger } from './ui/dialog';
import { Popover, PopoverContent, PopoverTrigger } from './ui/popover';
import { AuthButton } from './AuthButton';
import { HabitForm, HabitFormValues } from './HabitForm';
import { HabitCard, GraphViewMode, RecentDayOption } from './HabitCard';

const RECENT_DAY_OPTIONS: RecentDayOption[] = [2, 3, 4, 5, 6, 7];
const NO_LOGS: Record<string, number> = {};

export function HabitList() {
  const { habits, logs, addHabit, deleteHabit, updateHabit, toggleHabitDate, updateHabitDate } = useHabits();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingHabit, setEditingHabit] = useState<Habit | null>(null);
  const [graphViewMode, setGraphViewMode] = useState<GraphViewMode>('year');
  const [recentDays, setRecentDays] = useState<RecentDayOption>(5);

  useEffect(preloadIconSet, []);

  const openAddModal = () => {
    setEditingHabit(null);
    setIsModalOpen(true);
  };

  const openEditModal = useCallback((habit: Habit) => {
    setEditingHabit(habit);
    setIsModalOpen(true);
  }, []);

  const handleSubmit = (values: HabitFormValues) => {
    if (editingHabit) {
      updateHabit(editingHabit.id, values);
    } else {
      addHabit(values.name, values.color, values.icon, values.target, values.streakGoal);
    }
    setIsModalOpen(false);
  };

  return (
    <div className="max-w-5xl mx-auto p-4 pb-32 sm:p-6 sm:pb-32 lg:p-8 lg:pb-36 flex flex-col gap-4">
      <header className="flex items-center justify-between gap-3 border-b border-zinc-200 dark:border-zinc-800 pb-4 sm:pb-4">
        <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-100 whitespace-nowrap">
          Habit Tracker
        </h1>

        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          <AuthButton />
          <Dialog open={isModalOpen} onOpenChange={setIsModalOpen}>
            <DialogTrigger asChild>
              <button
                onClick={openAddModal}
                aria-label="Add habit"
                className="p-2 rounded-full bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 transition-transform hover:scale-105 active:scale-95"
              >
                <Plus size={20} />
              </button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-[425px] p-6 rounded-2xl">
              <HabitForm habit={editingHabit} onSubmit={handleSubmit} />
            </DialogContent>
          </Dialog>
        </div>
      </header>

      <div className="flex flex-col gap-4">
        {habits.length === 0 ? (
          <div className="text-center py-12 text-zinc-500 dark:text-zinc-400">
            No habits yet. Add one above to get started!
          </div>
        ) : (
          habits.map(habit => (
            <HabitCard
              key={habit.id}
              habit={habit}
              logs={logs[habit.id] || NO_LOGS}
              graphViewMode={graphViewMode}
              recentDays={recentDays}
              toggleHabitDate={toggleHabitDate}
              updateHabitDate={updateHabitDate}
              onEdit={openEditModal}
              onDelete={deleteHabit}
            />
          ))
        )}
      </div>

      <a
        href="https://atulpatildbz.github.io/Habitool/privacy.html"
        target="_blank"
        rel="noopener noreferrer"
        className="self-center text-xs text-zinc-400 dark:text-zinc-500 underline-offset-2 hover:underline"
      >
        Privacy policy
      </a>

      <div
        className="fixed left-1/2 -translate-x-1/2 z-40"
        style={{ bottom: 'calc(env(safe-area-inset-bottom) + 12px)' }}
      >
        <Popover>
          <PopoverTrigger asChild>
            <button
              type="button"
              className="inline-flex items-center gap-2 rounded-full border border-zinc-200 dark:border-zinc-700 bg-white/95 dark:bg-zinc-900/95 px-4 py-2.5 shadow-lg backdrop-blur-md"
              aria-label="Open view options"
            >
              <span className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                {graphViewMode === 'year' ? 'Year View' : `Last ${recentDays} days`}
              </span>
              <ChevronUp size={16} className="text-zinc-500 dark:text-zinc-400" />
            </button>
          </PopoverTrigger>
          <PopoverContent side="top" align="center" className="w-[min(92vw,320px)] rounded-2xl p-3">
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setGraphViewMode('year')}
                  className={cn(
                    "px-3 py-2 text-sm rounded-lg border transition-colors",
                    graphViewMode === 'year'
                      ? "border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900"
                      : "border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                  )}
                >
                  Year
                </button>
                <button
                  type="button"
                  onClick={() => setGraphViewMode('recent')}
                  className={cn(
                    "px-3 py-2 text-sm rounded-lg border transition-colors",
                    graphViewMode === 'recent'
                      ? "border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900"
                      : "border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                  )}
                >
                  Last X Days
                </button>
              </div>

              <div className="space-y-1.5">
                <div className="text-xs text-zinc-500 dark:text-zinc-400">Day window (2-7)</div>
                <div className="grid grid-cols-6 gap-1.5">
                  {RECENT_DAY_OPTIONS.map((days) => (
                    <button
                      key={days}
                      type="button"
                      onClick={() => {
                        setRecentDays(days);
                        setGraphViewMode('recent');
                      }}
                      className={cn(
                        "py-1.5 text-xs rounded-md border transition-colors",
                        graphViewMode === 'recent' && recentDays === days
                          ? "border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900"
                          : "border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                      )}
                    >
                      {days}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </PopoverContent>
        </Popover>
      </div>
    </div>
  );
}
