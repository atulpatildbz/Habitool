import { THEMES, updateSettings, useSettings } from '../lib/settings';
import { GraphViewOptions } from './GraphViewOptions';
import { Dialog, DialogContent, DialogTitle } from './ui/dialog';
import { OptionButton } from './ui/option-button';

const THEME_LABELS = { system: 'System', light: 'Light', dark: 'Dark' };

export function SettingsDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { theme } = useSettings();

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[95vw] max-w-sm p-6 rounded-2xl" aria-describedby={undefined}>
        <DialogTitle>Settings</DialogTitle>
        <section className="space-y-2">
          <h3 className="text-sm font-medium text-zinc-600 dark:text-zinc-400">Theme</h3>
          <div className="grid grid-cols-3 gap-2">
            {THEMES.map((option) => (
              <OptionButton key={option} selected={theme === option} onClick={() => updateSettings({ theme: option })}>
                {THEME_LABELS[option]}
              </OptionButton>
            ))}
          </div>
        </section>
        <section className="space-y-2">
          <h3 className="text-sm font-medium text-zinc-600 dark:text-zinc-400">Graph view</h3>
          <GraphViewOptions />
        </section>
      </DialogContent>
    </Dialog>
  );
}
