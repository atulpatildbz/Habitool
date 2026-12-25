import { useQueries } from "convex/react";
import { useEffect, useMemo, useState } from "react";
// @ts-ignore
import { api } from "../../convex/_generated/api";
import { PackedLogs, setPackedLog, unpackLogs } from "../../convex/packedLogs";
import { storage } from "../lib/storage";
import { reuseUnchangedHabitLogs } from "./reuseUnchanged";
import { HabitLog } from "./types";

type LogWindow = { from?: number; to?: number };

// Older than the app, to leave room for imported history. An empty window costs a few
// hundred bytes at launch and nothing after that.
const FIRST_YEAR = 2022;

/**
 * Split log history by when each log was created: one window per past year, one for this
 * year up to this month, and one from this month on. New logs land in the last window, so
 * a tap re-reads and re-sends weeks of history instead of all of it.
 *
 * The first and last windows are open-ended and the rest share their edges, so every log
 * is in exactly one window whatever the device clock says.
 */
export function logWindows(now: Date): LogWindow[] {
  const year = now.getUTCFullYear();
  const edges: number[] = [];
  for (let y = FIRST_YEAR + 1; y <= year; y++) edges.push(Date.UTC(y, 0, 1));
  const month = Date.UTC(year, now.getUTCMonth(), 1);
  if (month !== edges[edges.length - 1]) edges.push(month);
  return [
    { to: edges[0] },
    ...edges.map((from, i) => (i + 1 < edges.length ? { from, to: edges[i + 1] } : { from })),
  ];
}

// Fixed for the life of the page. At a month or year rollover the last window simply keeps
// growing until the next launch, so there is never a moment when the windows don't match.
const WINDOWS = logWindows(new Date());

const WINDOW_QUERIES = Object.fromEntries(
  WINDOWS.map((args, i) => [i, { query: api.logs.getWindow, args }]),
);
const FULL_HISTORY_QUERY = { all: { query: api.logs.get, args: {} } };
const NO_QUERIES = {};
// Set while the windows aren't working, so the next launch asks for both at once instead of
// spending a round trip finding out again.
const WINDOWS_FAILED_KEY = "habitool:logWindowsFailed";
// `logs.get` stops here, so a result this long may be missing older logs.
const MAX_FULL_HISTORY_ROWS = 8192;

// Convex keeps the same array for a window that didn't change, so only decode it once.
const unpacked = new WeakMap<PackedLogs, HabitLog>();
function unpackOnce(packed: PackedLogs): HabitLog {
  let logs = unpacked.get(packed);
  if (!logs) unpacked.set(packed, (logs = unpackLogs(packed)));
  return logs;
}

type MergedWindows = { windows: HabitLog[]; logs: HabitLog };

/**
 * Merge the windows, keeping `prev`'s object for every habit none of whose windows
 * changed, so a tap re-copies one habit's history instead of everyone's.
 */
function mergeWindows(packed: PackedLogs[], prev: MergedWindows | undefined): MergedWindows {
  const windows = packed.map((p, i) => reuseUnchangedHabitLogs(prev?.windows[i], unpackOnce(p)));
  const logs: HabitLog = {};
  for (const window of windows) {
    for (const habitId in window) {
      logs[habitId] ??=
        prev?.logs[habitId] && windows.every((w, i) => w[habitId] === prev.windows[i][habitId])
          ? prev.logs[habitId]
          : Object.assign({}, ...windows.map((w) => w[habitId]));
    }
  }
  return { windows, logs };
}

function logsFromRows(rows: any[]): HabitLog {
  const logs: HabitLog = {};
  for (const { habitId, date, value } of rows) (logs[habitId] ??= {})[date] = value;
  return logs;
}

/**
 * The signed-in user's logs, or `undefined` until all of them have arrived.
 *
 * While any window is failing (the backend may predate `getWindow`) this also subscribes to
 * the full history and uses that. The windows stay subscribed, so it goes back to them as
 * soon as they all work. If both fail it stays on the last complete result rather than a
 * partial one.
 */
export function useCloudLogs(): HabitLog | undefined {
  const [failedLastTime] = useState(() => storage.getItem(WINDOWS_FAILED_KEY) !== null);

  // Unlike `useQuery`, `useQueries` returns errors instead of throwing them.
  const windows = useQueries(WINDOW_QUERIES);
  const windowsFailed = Object.values(windows).some((result) => result instanceof Error);
  const packed = Object.values(windows);
  const windowsWork = packed.every(Array.isArray);
  const [lastMerged, setLastMerged] = useState<MergedWindows & { source: typeof windows }>();
  let merged = lastMerged;
  if (windowsWork && merged?.source !== windows) {
    merged = { source: windows, ...mergeWindows(packed, merged) };
    setLastMerged(merged);
  }
  const windowLogs = windowsWork ? merged?.logs : undefined;

  const { all } = useQueries(
    windowsFailed || (failedLastTime && !windowsWork) ? FULL_HISTORY_QUERY : NO_QUERIES,
  );
  const fullHistory = useMemo(
    () => (Array.isArray(all) && all.length < MAX_FULL_HISTORY_ROWS ? logsFromRows(all) : undefined),
    [all],
  );

  useEffect(() => {
    try {
      if (windowsFailed) storage.setItem(WINDOWS_FAILED_KEY, "1");
      else if (windowsWork) storage.removeItem(WINDOWS_FAILED_KEY);
    } catch {
      // Storage is full; the next launch just takes the extra round trip.
    }
  }, [windowsFailed, windowsWork]);

  const logs = windowLogs ?? fullHistory;
  const [lastComplete, setLastComplete] = useState<HabitLog>();
  // Before sign-in completes every query returns an empty list. Never hold on to that: it
  // would stand in for the real logs, and be cached, if the signed-in queries then failed.
  if (logs && logs !== lastComplete && Object.keys(logs).length > 0) setLastComplete(logs);
  return logs ?? lastComplete;
}

/** Optimistic counterpart of the `logs.toggle` mutation. */
export function toggleCloudLog(store: any, habitId: string, date: string, target: number) {
  const nextValue = (value = 0) => (value >= target ? 0 : target);

  const rows = store.getQuery(api.logs.get, {});
  if (rows !== undefined) {
    const existing = rows.find((l: any) => l.habitId === habitId && l.date === date);
    const value = nextValue(existing?.value);
    const others = rows.filter((l: any) => l !== existing);
    store.setQuery(api.logs.get, {}, value === 0 ? others : [...others, { ...existing, habitId, date, value }]);
  }

  const windows = WINDOWS.map((args) => ({ args, packed: store.getQuery(api.logs.getWindow, args) as PackedLogs | undefined }));
  if (windows.some(({ packed }) => packed === undefined)) return;
  // An existing log stays in the window it was created in; a new one goes in the last.
  const { args, packed } =
    windows.find((w) => unpackOnce(w.packed!)[habitId]?.[date] !== undefined) ??
    windows[windows.length - 1];
  const value = nextValue(unpackOnce(packed!)[habitId]?.[date]);
  store.setQuery(api.logs.getWindow, args, setPackedLog(packed!, habitId, date, value));
}

/** Optimistically drop every log of a deleted habit. */
export function removeCloudLogs(store: any, habitId: string) {
  const rows = store.getQuery(api.logs.get, {});
  if (rows !== undefined) store.setQuery(api.logs.get, {}, rows.filter((l: any) => l.habitId !== habitId));
  for (const { args, value } of store.getAllQueries(api.logs.getWindow)) {
    if (value?.some((run: any) => run[0] === habitId)) {
      store.setQuery(api.logs.getWindow, args, value.filter((run: any) => run[0] !== habitId));
    }
  }
}
