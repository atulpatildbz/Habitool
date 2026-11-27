import { useState } from 'react';
import { HabitLog } from './types';

function shallowEqual(a: Record<string, number>, b: Record<string, number>) {
  const aKeys = Object.keys(a);
  if (aKeys.length !== Object.keys(b).length) return false;
  for (const key of aKeys) if (a[key] !== b[key]) return false;
  return true;
}

/**
 * Keep each habit's log object identity when its contents didn't change, so memoized
 * habit cards only re-render for the habit that was actually edited.
 */
export function reuseUnchangedHabitLogs(prev: HabitLog | undefined, next: HabitLog): HabitLog {
  if (!prev) return next;
  const out: HabitLog = {};
  for (const habitId in next) {
    const before = prev[habitId];
    out[habitId] = before && shallowEqual(before, next[habitId]) ? before : next[habitId];
  }
  return out;
}

/** Render-safe wrapper: remembers the previous result via state, not a mutated ref. */
export function useStableHabitLogs(next: HabitLog): HabitLog {
  const [state, setState] = useState(() => ({ source: next, value: next }));
  if (state.source === next) return state.value;
  const value = reuseUnchangedHabitLogs(state.value, next);
  setState({ source: next, value });
  return value;
}
