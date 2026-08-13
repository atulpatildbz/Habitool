import { useWorkout } from '../data/WorkoutContext';
import { getCurrentWorkoutProgram } from '../model/program';

export function WorkoutPlanView() {
  const { state } = useWorkout();
  const sequence = state.activeSequenceId ? state.sequencesById[state.activeSequenceId] : undefined;
  const program = sequence?.program ?? getCurrentWorkoutProgram();
  const currentPosition = sequence ? (sequence.startingPosition + sequence.completedSteps) % program.days.length : 0;
  return <div className="space-y-3"><div><h2 className="text-lg font-semibold">Seven-day plan</h2><p className="text-sm text-zinc-500">Read-only program snapshot. Your current step is marked.</p></div>{program.days.map((day, index) => <details key={day.id} open={index === currentPosition} className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900"><summary className="cursor-pointer font-semibold">{index === currentPosition ? 'Current · ' : ''}{day.name} <span className="font-normal text-zinc-500">({day.originalWeekday})</span></summary><p className="mt-3 text-sm text-zinc-500">{day.guidance}</p>{(['full', 'short', 'snacks'] as const).map((pathId) => <div key={pathId} className="mt-3"><h3 className="text-xs font-semibold uppercase tracking-wide text-zinc-500">{day.paths[pathId].label}</h3><ul className="mt-1 list-disc space-y-1 pl-5 text-sm">{day.items.flatMap((item) => item.prescriptions[pathId] ? [<li key={item.id}>{item.prescriptions[pathId]!.sourceText}</li>] : [])}</ul></div>)}</details>)}</div>;
}
