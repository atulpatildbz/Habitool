import { useState } from 'react';
import { useWorkout } from '../data/WorkoutContext';
import { WorkoutSection } from '../model/types';

export function ExercisePicker({ section = 'main' }: { section?: WorkoutSection }) {
  const { dispatch } = useWorkout();
  const [name, setName] = useState('');
  return <form onSubmit={(e) => { e.preventDefault(); if (!name.trim()) return; dispatch({ type: 'addExercise', section, personal: { name: name.trim(), modality: 'reps', loadSupport: 'none' } }); setName(''); }} className="flex gap-2"><input aria-label="Personal exercise name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Add personal exercise" className="min-w-0 flex-1 rounded-lg border border-zinc-200 bg-transparent px-3 py-2 text-sm dark:border-zinc-700" /><button className="rounded-lg border border-zinc-200 px-3 py-2 text-sm font-medium dark:border-zinc-700">Add</button></form>;
}
