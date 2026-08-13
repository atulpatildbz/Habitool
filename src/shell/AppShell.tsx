import { useState } from 'react';
import { AuthButton } from '../components/AuthButton';
import { HabitList } from '../components/HabitList';
import { cn } from '../lib/utils';
import { WorkoutApp } from '../workout/components/WorkoutApp';

type Surface = 'habits' | 'workout';

export function AppShell() {
  const [surface, setSurface] = useState<Surface>('habits');
  return <div><header className="sticky top-[env(safe-area-inset-top)] z-30 border-b border-zinc-200 bg-zinc-50/95 px-4 py-2 backdrop-blur dark:border-zinc-800 dark:bg-zinc-950/95"><div className="mx-auto flex max-w-5xl items-center justify-between gap-3"><nav aria-label="App sections" className="flex rounded-xl bg-zinc-200/70 p-1 dark:bg-zinc-800"><button onClick={() => setSurface('habits')} aria-pressed={surface === 'habits'} className={cn('rounded-lg px-3 py-1.5 text-sm font-semibold', surface === 'habits' && 'bg-white shadow-sm dark:bg-zinc-900')}>Habits</button><button onClick={() => setSurface('workout')} aria-pressed={surface === 'workout'} className={cn('rounded-lg px-3 py-1.5 text-sm font-semibold', surface === 'workout' && 'bg-white shadow-sm dark:bg-zinc-900')}>Workout</button></nav><AuthButton /></div></header><div hidden={surface !== 'habits'}><HabitList showAuth={false} /></div><div hidden={surface !== 'workout'}><WorkoutApp /></div></div>;
}
