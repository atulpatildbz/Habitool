import { useState } from 'react';
import { HabitLog } from './types';

function shallowEqual(a: Record<string, number>, b: Record<string, number>) {
  if (a === b) return true;
  const aKeys = Object.keys(a);
  if (aKeys.length !== Object.keys(b).length) return false;
  for (const key of aKeys) if (a[key] !== b[key]) return false;
  return true;
}

/**
 * Keep each habit's log object identity when its contents didn't change, so memoized
 * habit cards only re-render for the habit that was actually edited. Returns `prev`
 * itself when nothing changed at all.
 */
export function reuseUnchangedHabitLogs(prev: HabitLog | undefined, next: HabitLog): HabitLog {
  if (!prev) return next;
  const out: HabitLog = {};
  let changed = Object.keys(prev).length !== Object.keys(next).length;
  for (const habitId in next) {
    const before = prev[habitId];
    out[habitId] = before && shallowEqual(before, next[habitId]) ? before : next[habitId];
    if (out[habitId] !== before) changed = true;
  }
  return changed ? out : prev;
}

/** Render-safe wrapper: remembers the previous result via state, not a mutated ref. */
export function useStableHabitLogs(next: HabitLog): HabitLog {
  const [state, setState] = useState(() => ({ source: next, value: next }));
  if (state.source === next) return state.value;
  const value = reuseUnchangedHabitLogs(state.value, next);
  setState({ source: next, value });
  return value;
}
