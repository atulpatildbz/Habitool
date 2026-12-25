import { useSyncExternalStore } from 'react';
import { eachDayOfInterval, endOfWeek, format, isSameDay, startOfDay, startOfWeek, subDays } from 'date-fns';

function buildYear(today: Date) {
  // 52 weeks = 364 days. Let's start 364 days ago.
  const interval = { start: startOfWeek(subDays(today, 364)), end: endOfWeek(today) };
  const days = eachDayOfInterval(interval).map((day) => ({
    day,
    time: day.getTime(),
    dateStr: format(day, 'yyyy-MM-dd'),
    label: format(day, 'MMM d, yyyy'),
    isToday: isSameDay(day, today),
    isFutureDate: day > today,
  }));

  const weeks: (typeof days)[] = [];
  // The first week that starts in a new month carries that month's name.
  const months: { week: number; label: string }[] = [];
  for (let i = 0; i < days.length; i += 7) {
    if (i === 0 || days[i].day.getMonth() !== days[i - 7].day.getMonth()) {
      months.push({ week: weeks.length, label: format(days[i].day, 'MMM') });
    }
    weeks.push(days.slice(i, i + 7));
  }

  return { weeks, months };
}

export type Year = ReturnType<typeof buildYear>;

let builtFor = NaN;
let year: Year;

/** The table shared by all year graphs. Rebuilt only when the local day (or time zone) changes. */
export function getYear() {
  const today = startOfDay(new Date());
  if (today.getTime() !== builtFor) {
    builtFor = today.getTime();
    year = buildYear(today);
  }
  return year;
}

const listeners = new Set<() => void>();
const notify = () => listeners.forEach((listener) => listener());
let timer: ReturnType<typeof setInterval> | undefined;

function subscribe(listener: () => void) {
  if (listeners.size === 0) {
    // Polling, unlike a timeout set for midnight, also catches up after the device slept.
    timer = setInterval(notify, 60_000);
    document.addEventListener('visibilitychange', notify);
  }
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', notify);
    }
  };
}

/** The shared year, re-rendering the caller when the day changes while the app stays open. */
export const useYear = () => useSyncExternalStore(subscribe, getYear);
