import { Dialog, DialogContent, DialogTitle, DialogTrigger } from '../../components/ui/dialog';
import { useWorkout } from '../data/WorkoutContext';
import { getUnresolvedItems } from '../model/workoutReducer';

export function FinishWorkoutDialog() {
  const { state, dispatch } = useWorkout();
  const unresolved = getUnresolvedItems(state);
  return <Dialog><DialogTrigger asChild><button type="button" className="rounded-xl bg-zinc-900 px-4 py-3 font-semibold text-white dark:bg-zinc-100 dark:text-zinc-900">Finish day</button></DialogTrigger><DialogContent className="max-h-[85vh] overflow-y-auto rounded-2xl p-6"><DialogTitle>Finish workout day</DialogTitle>{unresolved.length ? <><p className="mt-2 text-sm text-zinc-500">Resolve required work before finishing.</p><div className="mt-4 space-y-2">{unresolved.map((item) => <div key={item.id} className="flex items-center justify-between gap-3 rounded-lg border border-zinc-200 p-3 dark:border-zinc-700"><span className="text-sm">{item.name}</span><div className="flex gap-2"><button onClick={() => dispatch({ type: 'updateItem', itemId: item.id, updates: { state: 'completed' } })} className="text-xs font-semibold">Complete</button><button onClick={() => dispatch({ type: 'updateItem', itemId: item.id, updates: { state: 'skipped' } })} className="text-xs text-zinc-500">Skip</button></div></div>)}</div></> : <><p className="mt-2 text-sm text-zinc-500">All expected work is resolved.</p><button onClick={() => dispatch({ type: 'finishDay' })} className="mt-5 w-full rounded-xl bg-zinc-900 px-4 py-3 font-semibold text-white dark:bg-zinc-100 dark:text-zinc-900">Confirm finish</button></>}</DialogContent></Dialog>;
}
