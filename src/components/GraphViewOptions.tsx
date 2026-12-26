import { RECENT_DAY_OPTIONS, updateSettings, useSettings } from '../lib/settings';
import { OptionButton } from './ui/option-button';

export function GraphViewOptions() {
  const { graphViewMode, recentDays } = useSettings();

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2">
        <OptionButton selected={graphViewMode === 'year'} onClick={() => updateSettings({ graphViewMode: 'year' })}>
          Year
        </OptionButton>
        <OptionButton selected={graphViewMode === 'recent'} onClick={() => updateSettings({ graphViewMode: 'recent' })}>
          Last X Days
        </OptionButton>
      </div>

      <div className="space-y-1.5">
        <div className="text-xs text-zinc-500 dark:text-zinc-400">Day window (2-7)</div>
        <div className="grid grid-cols-6 gap-1.5">
          {RECENT_DAY_OPTIONS.map((days) => (
            <OptionButton
              key={days}
              selected={graphViewMode === 'recent' && recentDays === days}
              onClick={() => updateSettings({ graphViewMode: 'recent', recentDays: days })}
              className="px-0 py-1.5 text-xs rounded-md"
            >
              {days}
            </OptionButton>
          ))}
        </div>
      </div>
    </div>
  );
}
