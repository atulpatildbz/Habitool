import { ButtonHTMLAttributes } from 'react';
import { cn } from '../../lib/utils';

/** One choice in a row where exactly one is selected. */
export function OptionButton({ selected, className, ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { selected: boolean }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      className={cn(
        "px-3 py-2 text-sm rounded-lg border transition-colors",
        className,
        selected
          ? "border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900"
          : "border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800"
      )}
      {...props}
    />
  );
}
