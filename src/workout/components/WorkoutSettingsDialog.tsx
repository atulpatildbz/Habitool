import { Settings } from 'lucide-react';
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from '../../components/ui/dialog';
import { useWorkout } from '../data/WorkoutContext';

export function WorkoutSettingsDialog() {
  const { state, dispatch } = useWorkout();
  return <Dialog><DialogTrigger asChild><button aria-label="Workout settings" className="rounded-full border border-zinc-200 p-2 dark:border-zinc-700"><Settings size={18} /></button></DialogTrigger><DialogContent className="rounded-2xl p-6"><DialogTitle>Workout settings</DialogTitle><fieldset className="mt-4 space-y-2"><legend className="text-sm font-medium">Preferred load unit</legend>{(['kg', 'lb'] as const).map((unit) => <label key={unit} className="flex items-center gap-2 text-sm"><input type="radio" name="unit" checked={state.settings.loadUnit === unit} onChange={() => dispatch({ type: 'updateSettings', loadUnit: unit })} /> {unit}</label>)}</fieldset><p className="mt-3 text-xs text-zinc-500">Existing sets keep the unit they were logged with.</p></DialogContent></Dialog>;
}
