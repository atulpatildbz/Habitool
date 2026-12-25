import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState, KeyboardEvent, MouseEvent, PointerEvent } from 'react';
import { cn } from '../lib/utils';
import { useYear } from '../lib/yearDays';
import { Habit } from '../hooks/useHabits';

interface ContributionGraphProps {
  habit: Habit;
  logs: { [dateString: string]: number };
  onToggleDate: (date: Date) => void;
}

const CELL = 12;
const GAP = 4;
const PITCH = CELL + GAP;
const TOUCH_MARGIN = 9; // px around the graph where a touch still counts
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const ARROWS: Record<string, number> = { ArrowLeft: -7, ArrowRight: 7, ArrowUp: -1, ArrowDown: 1 };
const BACK_STEPS = [{ by: -7, label: 'Previous week' }, { by: -1, label: 'Previous day' }];
const FORWARD_STEPS = [{ by: 1, label: 'Next day' }, { by: 7, label: 'Next week' }];

const cellPosition = (index: number) => ({ left: Math.floor(index / 7) * PITCH, top: (index % 7) * PITCH });

const opacityFor = (val: number, target: number) => (val >= target ? 1 : Math.max(0.3, val / target));

/** A 12px square with 3px rounded corners. */
const cellPath = (index: number) => {
  const { left, top } = cellPosition(index);
  return `M${left + 3} ${top}h6a3 3 0 0 1 3 3v6a3 3 0 0 1-3 3h-6a3 3 0 0 1-3-3v-6a3 3 0 0 1 3-3z`;
};

const pointIn = (e: MouseEvent) => {
  const rect = e.currentTarget.getBoundingClientRect();
  return { x: e.clientX - rect.left, y: e.clientY - rect.top };
};

const clamp = (value: number, max: number) => Math.min(Math.max(value, 0), max);

/**
 * The day a press lands on, or -1 for none. Future days never count.
 * A mouse must be on the cell itself. A finger is wider than a cell, so a touch in a gap or just
 * outside the graph takes the nearest day, as browsers do for touches between small buttons.
 */
const pressedDay = (e: PointerEvent, weekCount: number, todayIndex: number) => {
  const { x, y } = pointIn(e);
  const width = weekCount * PITCH - GAP;
  const height = 7 * PITCH - GAP;
  const isTouch = e.pointerType === 'touch';
  const margin = isTouch ? TOUCH_MARGIN : 0;
  if (x < -margin || y < -margin || x >= width + margin || y >= height + margin) return -1;
  if (!isTouch && (x % PITCH >= CELL || y % PITCH >= CELL)) return -1;
  const week = Math.floor((clamp(x, width) + GAP / 2) / PITCH);
  const weekday = Math.floor((clamp(y, height) + GAP / 2) / PITCH);
  const index = week * 7 + weekday;
  return index <= todayIndex ? index : -1;
};

/**
 * The year is one SVG with one path per distinct fill, because a button per day (371 per habit)
 * made long lists slow. Pointers are mapped to a day by position. Keyboard and screen reader users
 * get one real button that sits on the selected day and moves with the arrow keys or step buttons.
 */
export const ContributionGraph = memo(function ContributionGraph({ habit, logs, onToggleDate }: ContributionGraphProps) {
  const { days, months, weekCount, todayIndex } = useYear();
  const scrollRef = useRef<HTMLDivElement>(null);
  const dayButtonRef = useRef<HTMLButtonElement>(null);
  const focusDayButton = useRef(false);
  const pressed = useRef({ index: -1, slop: 0 });
  const [hoverIndex, setHoverIndex] = useState(-1);
  // Kept as a time, not an index, so it stays on the same day when the year moves on. null = today.
  const [selectedTime, setSelectedTime] = useState<number | null>(null);
  const [announcement, setAnnouncement] = useState('');

  useEffect(() => {
    const timer = setTimeout(() => {
      if (scrollRef.current) {
        scrollRef.current.scrollLeft = scrollRef.current.scrollWidth;
      }
    }, 50);
    return () => clearTimeout(timer);
  }, []);

  const target = habit.target || 1;
  const createdAtTime = useMemo(() => new Date(habit.createdAt).getTime(), [habit.createdAt]);

  const valueOf = (index: number) => logs[days[index].dateStr] || 0;
  const labelOf = (index: number) => `${days[index].label}: ${valueOf(index)} / ${target}`;

  const { empty, beforeCreation, filled } = useMemo(() => {
    let empty = '';
    let beforeCreation = '';
    const filled = new Map<number, string>(); // opacity -> path
    for (let i = 0; i <= todayIndex; i++) {
      const val = logs[days[i].dateStr] || 0;
      if (val > 0) {
        const opacity = opacityFor(val, target);
        filled.set(opacity, (filled.get(opacity) ?? '') + cellPath(i));
      } else if (days[i].time < createdAtTime) {
        beforeCreation += cellPath(i);
      } else {
        empty += cellPath(i);
      }
    }
    return { empty, beforeCreation, filled: [...filled] };
  }, [days, todayIndex, logs, target, createdAtTime]);

  const found = selectedTime === null ? -1 : days.findIndex((d) => d.time === selectedTime);
  const selectedIndex = found === -1 ? todayIndex : found;
  const canSelect = (index: number) => index >= 0 && index <= todayIndex;

  // The day button is keyed by day, so arrow keys move focus to a new element. Screen readers
  // announce that reliably, unlike a changed label on the element that already has focus.
  useLayoutEffect(() => {
    if (focusDayButton.current) dayButtonRef.current?.focus();
    focusDayButton.current = false;
  }, [selectedTime]);

  const handleKeyDown = (e: KeyboardEvent) => {
    if (!(e.key in ARROWS) || e.altKey || e.ctrlKey || e.metaKey) return;
    e.preventDefault();
    const next = selectedIndex + ARROWS[e.key];
    if (!canSelect(next)) return;
    focusDayButton.current = true;
    setAnnouncement('');
    setSelectedTime(days[next].time);
  };

  const step = (by: number) => {
    const next = selectedIndex + by;
    if (!canSelect(next)) return;
    setSelectedTime(days[next].time);
    setAnnouncement(`${labelOf(next)}, ${valueOf(next) >= target ? 'done' : 'not done'}`);
  };

  const handlePointerMove = (e: PointerEvent) => {
    if (e.pointerType !== 'touch') setHoverIndex(pressedDay(e, weekCount, todayIndex));
  };

  const handlePointerDown = (e: PointerEvent) => {
    // Browsers round click coordinates to whole pixels, so allow 1px more than the day's own area.
    const slop = (e.pointerType === 'touch' ? GAP / 2 : 0) + 1;
    pressed.current = { index: pressedDay(e, weekCount, todayIndex), slop };
  };

  const handleClick = (e: MouseEvent) => {
    // Like a button, only count a press that starts and ends on the same day.
    const { index, slop } = pressed.current;
    if (index === -1) return;
    const { x, y } = pointIn(e);
    const { left, top } = cellPosition(index);
    const isOver = (pos: number, start: number) => pos >= start - slop && pos <= start + CELL + slop;
    if (isOver(clamp(x, weekCount * PITCH - GAP), left) && isOver(clamp(y, 7 * PITCH - GAP), top)) {
      onToggleDate(days[index].day);
    }
  };

  const renderStep = ({ by, label }: { by: number; label: string }) => (
    <button
      key={by}
      type="button"
      tabIndex={-1}
      aria-disabled={!canSelect(selectedIndex + by)}
      onClick={() => step(by)}
      className="sr-only"
    >
      {label}
    </button>
  );

  const hoverVal = hoverIndex === -1 ? 0 : valueOf(hoverIndex);

  return (
    <div ref={scrollRef} className="flex flex-col gap-2 overflow-x-auto pb-4 scrollbar-hide">
      <div className="relative shrink-0 text-[10px] text-zinc-500 h-4" style={{ width: 32 + weekCount * PITCH - GAP }}>
        {months.map(({ week, label }) => (
          <span key={week} className="absolute whitespace-nowrap" style={{ left: 32 + week * PITCH }}>{label}</span>
        ))}
      </div>
      
      <div className="flex gap-1 min-w-max">
        <div className="flex flex-col gap-1 text-[10px] text-zinc-500 pr-2 justify-between py-0.5 w-6 shrink-0">
          {WEEKDAYS.map((name, i) => (
            <span key={name} className={cn("leading-3", i % 2 === 1 && "opacity-0")}>{name}</span>
          ))}
        </div>

        <div className="relative shrink-0">
          <div
            onPointerMove={handlePointerMove}
            onPointerLeave={() => setHoverIndex(-1)}
            onPointerDown={handlePointerDown}
            onClick={handleClick}
            className="[-webkit-tap-highlight-color:transparent]"
          >
            <svg width={weekCount * PITCH - GAP} height={7 * PITCH - GAP} aria-hidden="true" className="block fill-none">
              <path d={empty} className="fill-zinc-100 dark:fill-zinc-800" />
              <path d={beforeCreation} className="fill-zinc-100/50 dark:fill-zinc-800/30" />
              {filled.map(([opacity, d]) => (
                <path key={opacity} d={d} opacity={opacity} style={{ fill: habit.color }} />
              ))}
            </svg>
            {/* Catches touches just outside the graph. The right side has only 4px before it scrolls. */}
            <div className="absolute -inset-y-[9px] -left-[9px] -right-1" />
            {hoverIndex !== -1 && (
              <div
                aria-hidden="true"
                title={labelOf(hoverIndex)}
                className={cn(
                  "absolute w-3 h-3 rounded-[3px] ring-2",
                  hoverVal === 0 && "ring-zinc-300 dark:ring-zinc-600"
                )}
                style={{ ...cellPosition(hoverIndex), opacity: hoverVal > 0 ? opacityFor(hoverVal, target) : undefined }}
              />
            )}
          </div>

          {/* No pointer events: a tap near this button must go to the day under the finger. */}
          <div
            role="group"
            aria-label={`${habit.name}, past year. Arrow keys move between days.`}
            className="absolute w-3 h-3 pointer-events-none"
            style={cellPosition(selectedIndex)}
          >
            {BACK_STEPS.map(renderStep)}
            <button
              key={days[selectedIndex].time}
              ref={dayButtonRef}
              type="button"
              aria-pressed={valueOf(selectedIndex) >= target}
              onKeyDown={handleKeyDown}
              onClick={() => onToggleDate(days[selectedIndex].day)}
              className="block w-3 h-3 rounded-[3px]"
              title={labelOf(selectedIndex)}
            />
            {FORWARD_STEPS.map(renderStep)}
            <span role="status" className="sr-only">{announcement}</span>
          </div>
        </div>
      </div>
    </div>
  );
});
