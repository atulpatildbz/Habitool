import { useState } from 'react';
import { cn } from '../../lib/utils';
import { TodayWorkoutView } from './TodayWorkoutView';
import { WorkoutHistoryView } from './WorkoutHistoryView';
import { WorkoutPlanView } from './WorkoutPlanView';
import { WorkoutSettingsDialog } from './WorkoutSettingsDialog';

type View = 'today' | 'history' | 'plan';

export function WorkoutApp() {
  const [view, setView] = useState<View>('today');
  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-4 p-4 pb-24 sm:p-6 lg:p-8">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-xl font-bold tracking-tight sm:text-2xl">Workout</h1>
        <WorkoutSettingsDialog />
      </div>
      <nav aria-label="Workout views" className="grid grid-cols-3 rounded-xl bg-zinc-100 p-1 dark:bg-zinc-900">
        {(['today', 'history', 'plan'] as const).map((name) => (
          <button key={name} type="button" onClick={() => setView(name)} className={cn('rounded-lg px-3 py-2 text-sm font-medium capitalize', view === name ? 'bg-white text-zinc-950 shadow-sm dark:bg-zinc-800 dark:text-white' : 'text-zinc-500')}>{name}</button>
        ))}
      </nav>
      {view === 'today' && <TodayWorkoutView />}
      {view === 'history' && <WorkoutHistoryView />}
      {view === 'plan' && <WorkoutPlanView />}
    </div>
  );
}
