import { useDeferredValue, useEffect, useMemo, useState, FormEvent, UIEvent } from 'react';
import { Settings2 } from 'lucide-react';
import { loadIconSet, useIconSet } from '../lib/iconSet';
import { cn } from '../lib/utils';
import { Habit } from '../hooks/useHabits';
import { IconShape } from './HabitIcon';
import { DialogTitle } from './ui/dialog';

export const COLORS = [
  '#10b981', // emerald-500
  '#3b82f6', // blue-500
  '#f59e0b', // amber-500
  '#ef4444', // red-500
  '#8b5cf6', // violet-500
  '#ec4899', // pink-500
];

// Pinned to the installed lucide-react version; fetched once, only when the form opens.
const ICON_TAGS_URL = 'https://unpkg.com/lucide-static@0.546.0/tags.json';
let iconTagsPromise: Promise<Record<string, string[]>> | null = null;
function loadIconTags() {
  iconTagsPromise ??= fetch(ICON_TAGS_URL)
    .then(res => {
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.json() as Promise<Record<string, string[]>>;
    })
    .catch(err => {
      console.error('Failed to load icon tags', err);
      iconTagsPromise = null;
      return {} as Record<string, string[]>;
    });
  return iconTagsPromise;
}

export type HabitFormValues = {
  name: string;
  color: string;
  icon: string;
  target: number;
  streakGoal?: number;
};

/**
 * Add/edit form. Mounted fresh each time the dialog opens (Radix unmounts closed
 * content), so its keystrokes re-render only this form, not the habit list.
 */
export function HabitForm({ habit, onSubmit }: { habit: Habit | null; onSubmit: (values: HabitFormValues) => void }) {
  const [newHabitName, setNewHabitName] = useState(habit?.name ?? '');
  const [selectedColor, setSelectedColor] = useState(habit?.color ?? COLORS[0]);
  const [selectedIcon, setSelectedIcon] = useState(habit?.icon || 'Activity');
  const [iconSearch, setIconSearch] = useState('');
  const deferredIconSearch = useDeferredValue(iconSearch);
  const [iconTags, setIconTags] = useState<Record<string, string[]>>({});
  const iconSet = useIconSet();
  const [showAdvanced, setShowAdvanced] = useState(!!habit && (!!habit.streakGoal || (habit.target || 1) > 1));
  const [target, setTarget] = useState(habit?.target || 1);
  const [streakGoal, setStreakGoal] = useState<number | ''>(habit?.streakGoal || '');
  const [visibleIconCount, setVisibleIconCount] = useState(100);
  const modalMode = habit ? 'edit' : 'add';

  useEffect(() => {
    loadIconSet();
    let cancelled = false;
    loadIconTags().then(tags => { if (!cancelled) setIconTags(tags); });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    setVisibleIconCount(100);
  }, [deferredIconSearch]);

  const filteredIcons = useMemo(() => {
    if (typeof iconSet === 'string') return [];
    const icons = [...iconSet];
    const searchLower = deferredIconSearch.toLowerCase();
    if (!searchLower) return icons;

    const matchingPascalNames = new Set<string>();
    for (const [kebabName, tags] of Object.entries(iconTags)) {
      if (kebabName.includes(searchLower) || (tags as string[]).some(tag => tag.toLowerCase().includes(searchLower))) {
        const pascalName = kebabName.split('-').map(part => part.charAt(0).toUpperCase() + part.slice(1)).join('');
        matchingPascalNames.add(pascalName);
      }
    }

    return icons.filter(([name]) => name.toLowerCase().includes(searchLower) || matchingPascalNames.has(name));
  }, [deferredIconSearch, iconTags, iconSet]);

  const handleIconScroll = (e: UIEvent<HTMLDivElement>) => {
    const { scrollTop, clientHeight, scrollHeight } = e.currentTarget;
    if (scrollHeight - scrollTop <= clientHeight * 1.5) {
      setVisibleIconCount(prev => Math.min(prev + 100, filteredIcons.length));
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!newHabitName.trim()) return;
    onSubmit({
      name: newHabitName.trim(),
      color: selectedColor,
      icon: selectedIcon,
      target: target > 0 ? target : 1,
      streakGoal: streakGoal ? Number(streakGoal) : undefined,
    });
  };

  return (
    <>
      <DialogTitle className="text-xl font-semibold mb-4 text-zinc-900 dark:text-zinc-100">
        {modalMode === 'add' ? 'Add New Habit' : 'Edit Habit'}
      </DialogTitle>
      <form onSubmit={handleSubmit} className="flex flex-col gap-4 w-full">
        <input
          type="text"
          placeholder="Name your habit..."
          value={newHabitName}
          onChange={(e) => setNewHabitName(e.target.value)}
          className="px-4 py-3 w-full rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-500 dark:placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-zinc-900 dark:focus:ring-zinc-100 transition-shadow"
          autoFocus
        />
        <div className="flex flex-col gap-3 mt-2">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-zinc-600 dark:text-zinc-400">Color</span>
            <div className="flex items-center gap-2">
              {COLORS.map(color => (
                <button
                  key={color}
                  type="button"
                  onClick={() => setSelectedColor(color)}
                  className={cn(
                    "w-6 h-6 rounded-full transition-transform",
                    selectedColor === color ? "scale-110 ring-2 ring-offset-2 ring-zinc-900 dark:ring-zinc-100 dark:ring-offset-zinc-950" : "scale-100"
                  )}
                  style={{ backgroundColor: color }}
                />
              ))}
            </div>
          </div>
      
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-zinc-600 dark:text-zinc-400">Icon</span>
              <input
                type="text"
                placeholder="Search icons..."
                value={iconSearch}
                onChange={(e) => setIconSearch(e.target.value)}
                className="px-3 py-1.5 text-sm w-32 sm:w-40 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-500 dark:placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-zinc-900 dark:focus:ring-zinc-100"
              />
            </div>
            {typeof iconSet === 'string' ? (
              // Same height as the loaded grid, so nothing moves when the icons arrive.
              <div role="status" className="h-[168px] flex items-center justify-center gap-2 text-sm text-zinc-500 dark:text-zinc-400">
                {iconSet === 'loading' ? 'Loading icons...' : (
                  <>
                    Couldn't load icons.
                    <button type="button" onClick={() => loadIconSet()} className="font-medium underline underline-offset-2">
                      Try again
                    </button>
                  </>
                )}
              </div>
            ) : (
              <div
                className="grid grid-cols-7 gap-1.5 max-h-[168px] overflow-y-auto p-1 scrollbar-hide"
                onScroll={handleIconScroll}
              >
                {filteredIcons.slice(0, visibleIconCount).map(([iconName, node]) => (
                  <button
                    key={iconName}
                    type="button"
                    onClick={() => setSelectedIcon(iconName)}
                    className={cn(
                      "p-2 rounded-xl transition-colors flex items-center justify-center",
                      selectedIcon === iconName
                        ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900"
                        : "bg-zinc-100 text-zinc-600 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-400 dark:hover:bg-zinc-700"
                    )}
                    title={iconName}
                  >
                    <IconShape node={node} size={18} />
                  </button>
                ))}
              </div>
            )}
          </div>
      
          <div className="flex items-center justify-end mt-2">
            <button
              type="button"
              onClick={() => setShowAdvanced(!showAdvanced)}
              className={cn(
                "flex items-center gap-2 px-3 py-1.5 rounded-lg text-sm font-medium transition-colors",
                showAdvanced ? "bg-zinc-200 dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100" : "text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
              )}
            >
              <Settings2 size={16} />
              Advanced
            </button>
          </div>
        </div>
        
        {showAdvanced && (
          <div className="flex flex-col gap-4 p-4 mt-2 bg-zinc-50 dark:bg-zinc-900/50 rounded-xl border border-zinc-200 dark:border-zinc-800 text-sm">
            <label className="flex flex-col gap-1.5">
              <span className="text-zinc-600 dark:text-zinc-400 font-medium">Daily Target</span>
              <input 
                type="number" 
                min="1" 
                value={target} 
                onChange={(e) => setTarget(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-zinc-900 dark:focus:ring-zinc-100"
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-zinc-600 dark:text-zinc-400 font-medium">Streak Goal</span>
              <input 
                type="number" 
                min="1" 
                placeholder="Optional"
                value={streakGoal} 
                onChange={(e) => setStreakGoal(e.target.value ? Number(e.target.value) : '')}
                className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-500 dark:placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-zinc-900 dark:focus:ring-zinc-100"
              />
            </label>
          </div>
        )}
      
        <button
          type="submit"
          disabled={!newHabitName.trim()}
          className="w-full mt-4 py-3 rounded-xl bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 font-medium disabled:opacity-50 transition-opacity hover:bg-zinc-800 dark:hover:bg-zinc-200"
        >
          {modalMode === 'add' ? 'Create Habit' : 'Save Changes'}
        </button>
      </form>
    </>
  );
}
