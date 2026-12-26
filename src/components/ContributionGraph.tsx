import { memo, startTransition, useEffect, useMemo, useRef, useState, KeyboardEvent } from 'react';
import { flushSync } from 'react-dom';
import { cn } from '../lib/utils';
import { useYear, Year } from '../lib/yearDays';
import { Habit } from '../hooks/useHabits';

interface ContributionGraphProps {
  habit: Habit;
  logs: { [dateString: string]: number };
  onToggleDate: (date: Date) => void;
}

const CELL = 12;
const GAP = 4;
const PITCH = CELL + GAP;
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const ARROWS: Record<string, number> = { ArrowLeft: -7, ArrowRight: 7, ArrowUp: -1, ArrowDown: 1 };

const opacityFor = (val: number, target: number) => (val >= target ? 1 : Math.max(0.3, val / target));

/** Runs when the browser is idle. Safari has no requestIdleCallback, so it gets a short delay. */
const whenIdle = (callback: () => void) => {
  if (!window.requestIdleCallback) {
    const timer = setTimeout(callback, 200);
    return () => clearTimeout(timer);
  }
  const handle = requestIdleCallback(callback, { timeout: 1000 });
  return () => cancelIdleCallback(handle);
};

/**
 * A year is 371 buttons, too many to build for every habit before the first paint. Each graph
 * starts as a picture that looks the same (YearPicture), and has its buttons only while it is near
 * the screen: once the browser is idle, or right away if a pointer reaches it first.
 */
export const ContributionGraph = memo(function ContributionGraph({ habit, logs, onToggleDate }: ContributionGraphProps) {
  const year = useYear();
  const scrollRef = useRef<HTMLDivElement>(null);
  const [hasButtons, setHasButtons] = useState(false);
  const createdAtTime = useMemo(() => new Date(habit.createdAt).getTime(), [habit.createdAt]);

  useEffect(() => {
    const timer = setTimeout(() => {
      if (scrollRef.current) {
        scrollRef.current.scrollLeft = scrollRef.current.scrollWidth;
      }
    }, 50);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    let cancelIdle: (() => void) | undefined;
    // Half a screen of margin, so buttons are there before scrolling or keyboard focus arrives.
    const observer = new IntersectionObserver((entries) => {
      cancelIdle?.();
      cancelIdle = undefined;
      if (entries[entries.length - 1].isIntersecting) {
        cancelIdle = whenIdle(() => startTransition(() => setHasButtons(true)));
      } else if (!scrollRef.current?.contains(document.activeElement)) {
        // Every element left on the page makes dialogs and menus slower to open.
        startTransition(() => setHasButtons(false));
      }
    }, { rootMargin: '50% 0px' });
    observer.observe(scrollRef.current!);
    return () => {
      observer.disconnect();
      cancelIdle?.();
    };
  }, []);

  const graph = { habit, logs, year, createdAtTime };

  return (
    <div ref={scrollRef} className="flex flex-col gap-2 overflow-x-auto pb-4 scrollbar-hide">
      <div className="relative shrink-0 text-[10px] text-zinc-500 h-4" style={{ width: 32 + year.weeks.length * PITCH - GAP }}>
        {year.months.map(({ week, label }) => (
          <span key={week} className="absolute whitespace-nowrap" style={{ left: 32 + week * PITCH }}>{label}</span>
        ))}
      </div>
      
      <div className="flex gap-1 min-w-max">
        <div className="flex flex-col gap-1 text-[10px] text-zinc-500 pr-2 justify-between py-0.5 w-6 shrink-0">
          {WEEKDAYS.map((name, i) => (
            <span key={name} className={cn("leading-3", i % 2 === 1 && "opacity-0")}>{name}</span>
          ))}
        </div>

        {/* A touch enters before it becomes a tap, so the tap already lands on a real button. */}
        <div onPointerEnter={hasButtons ? undefined : () => flushSync(() => setHasButtons(true))}>
          {hasButtons ? <DayButtons {...graph} onToggleDate={onToggleDate} /> : <YearPicture {...graph} />}
        </div>
      </div>
    </div>
  );
});

interface GraphProps extends Omit<ContributionGraphProps, 'onToggleDate'> {
  year: Year;
  createdAtTime: number;
}

/** Looks like DayButtons, but is one SVG with one path per distinct fill. */
function YearPicture({ habit, logs, year, createdAtTime }: GraphProps) {
  const target = habit.target || 1;
  let empty = '';
  let beforeCreation = '';
  const filled = new Map<number, string>(); // opacity -> path

  year.weeks.forEach((week, wIndex) => week.forEach(({ time, dateStr, isFutureDate }, dIndex) => {
    if (isFutureDate) return;
    const val = logs[dateStr] || 0;
    // A 12px square with 3px rounded corners.
    const cell = `M${wIndex * PITCH + 3} ${dIndex * PITCH}h6a3 3 0 0 1 3 3v6a3 3 0 0 1-3 3h-6a3 3 0 0 1-3-3v-6a3 3 0 0 1 3-3z`;
    if (val > 0) {
      const opacity = opacityFor(val, target);
      filled.set(opacity, (filled.get(opacity) ?? '') + cell);
    } else if (time < createdAtTime) {
      beforeCreation += cell;
    } else {
      empty += cell;
    }
  }));

  return (
    <svg
      width={year.weeks.length * PITCH - GAP}
      height={7 * PITCH - GAP}
      aria-hidden="true"
      className="block fill-none pointer-events-none"
    >
      <path d={empty} className="fill-zinc-100 dark:fill-zinc-800" />
      <path d={beforeCreation} className="fill-zinc-100/50 dark:fill-zinc-800/30" />
      {[...filled].map(([opacity, d]) => (
        <path key={opacity} d={d} opacity={opacity} style={{ fill: habit.color }} />
      ))}
    </svg>
  );
}

function DayButtons({ habit, logs, year, createdAtTime, onToggleDate }: GraphProps & ContributionGraphProps) {
  const target = habit.target || 1;

  // Only today is a Tab stop; arrow keys reach the other days. Future days are disabled and come
  // last, so leaving them out keeps every other day's position.
  const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!(e.key in ARROWS) || e.altKey || e.ctrlKey || e.metaKey) return;
    e.preventDefault();
    const buttons = [...e.currentTarget.querySelectorAll<HTMLButtonElement>('button:enabled')];
    buttons[buttons.indexOf(e.target as HTMLButtonElement) + ARROWS[e.key]]?.focus();
  };

  return (
    <div className="flex gap-1" onKeyDown={handleKeyDown}>
      {year.weeks.map((week, wIndex) => (
        <div key={wIndex} className="flex flex-col gap-1 shrink-0">
          {week.map(({ day, time, dateStr, label, isFutureDate, isToday }, dIndex) => {
            const val = logs[dateStr] || 0;
            const isBeforeCreation = time < createdAtTime;

            return (
              <button
                key={dIndex}
                disabled={isFutureDate}
                tabIndex={isToday ? 0 : -1}
                aria-pressed={val >= target}
                onClick={() => onToggleDate(day)}
                className={cn(
                  "w-3 h-3 rounded-[3px] transition-all duration-200",
                  isFutureDate 
                    ? "bg-transparent cursor-default" 
                    : val > 0 
                      ? "hover:ring-2 hover:ring-opacity-50 cursor-pointer"
                      : isBeforeCreation
                        ? "bg-zinc-100/50 dark:bg-zinc-800/30 cursor-pointer hover:ring-2 hover:ring-zinc-300 dark:hover:ring-zinc-600"
                        : "bg-zinc-100 dark:bg-zinc-800 cursor-pointer hover:ring-2 hover:ring-zinc-300 dark:hover:ring-zinc-600"
                )}
                style={{
                  backgroundColor: val > 0 ? habit.color : undefined,
                  opacity: val > 0 ? opacityFor(val, target) : undefined,
                }}
                title={`${label}: ${val} / ${target}`}
              />
            );
          })}
        </div>
      ))}
    </div>
  );
}
