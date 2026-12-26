// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderHook } from '@testing-library/react';
import { getFunctionName } from 'convex/server';
import { setPackedLog, type PackedLogs } from '../../convex/packedLogs';

// Results by function name; `logs:getWindow` holds one entry per window, oldest first.
const server = vi.hoisted(() => ({ windows: [] as unknown[], all: undefined as unknown, askedForAll: false }));

// Like the real `useQueries`, hand back the same object until a result changes.
vi.mock('convex/react', async () => {
  const { useMemo } = await import('react');
  return {
    useQueries: (queries: object) =>
      useMemo(
        () => {
          if (!('0' in queries)) server.askedForAll = 'all' in queries;
          return Object.fromEntries(Object.keys(queries).map((key, i) => [key, key === 'all' ? server.all : server.windows[i]]));
        },
        [queries, server.windows, server.all],
      ),
  };
});

import { storage } from '../lib/storage';
import { logWindows, removeCloudLogs, toggleCloudLog, useCloudLogs } from './useCloudLogs';

const WINDOW_COUNT = logWindows(new Date()).length;
const windowsWith = (oldest: unknown, newest: unknown) =>
  Array.from({ length: WINDOW_COUNT }, (_, i) => (i === 0 ? oldest : i === WINDOW_COUNT - 1 ? newest : []));

const OLD: PackedLogs = [['h1', '2021-05-01', '1,1'], ['h2', '2021-05-01', '3']];
const NEW: PackedLogs = [['h1', '2026-12-01', '1']];

beforeEach(() => {
  server.windows = [];
  server.all = undefined;
  storage.removeItem('habitool:logWindowsFailed');
});

describe('logWindows', () => {
  it.each(['1970-01-01', '2022-01-01', '2026-12-31T23:59:59.999Z', '2027-01-01', '2027-02-01', '2040-06-15'])(
    'puts every creation time in exactly one window when the device clock says %s',
    (now) => {
      const windows = logWindows(new Date(now));
      const edges = windows.flatMap((w) => [w.from, w.to]).filter((t) => t !== undefined);
      const times = [0, Date.now(), Date.UTC(2100, 0), ...edges.flatMap((t) => [t - 0.5, t, t + 0.5])];
      for (const t of times) {
        expect(windows.filter((w) => t >= (w.from ?? -Infinity) && t < (w.to ?? Infinity))).toHaveLength(1);
      }
      expect(windows[windows.length - 1].to).toBeUndefined();
    },
  );
});

describe('useCloudLogs', () => {
  it('merges the windows once all of them have arrived', () => {
    server.windows = windowsWith(OLD, undefined);
    const { result, rerender } = renderHook(() => useCloudLogs());
    expect(result.current).toBeUndefined();

    server.windows = windowsWith(OLD, NEW);
    rerender();
    expect(result.current).toEqual({
      h1: { '2021-05-01': 1, '2021-05-02': 1, '2026-12-01': 1 },
      h2: { '2021-05-01': 3 },
    });
  });

  it('falls back to the full-history query when the backend has no getWindow', () => {
    server.windows = Array(WINDOW_COUNT).fill(new Error('Could not find public function'));
    const { result, rerender } = renderHook(() => useCloudLogs());
    expect(result.current).toBeUndefined();

    server.all = [{ habitId: 'h1', date: '2026-12-01', value: 2 }];
    rerender();
    expect(result.current).toEqual({ h1: { '2026-12-01': 2 } });
  });

  it('goes back to the windows once they all work again', () => {
    server.windows = windowsWith(OLD, new Error('timed out'));
    const { result, rerender } = renderHook(() => useCloudLogs());
    server.all = [{ habitId: 'h2', date: '2021-05-01', value: 3 }];
    rerender();
    expect(server.askedForAll).toBe(true);
    expect(result.current).toEqual({ h2: { '2021-05-01': 3 } });

    // Still loading, e.g. just redeployed: keep the full history until all have arrived.
    server.windows = windowsWith(OLD, undefined);
    rerender();
    expect(result.current).toEqual({ h2: { '2021-05-01': 3 } });

    server.windows = windowsWith(OLD, NEW);
    rerender();
    expect(server.askedForAll).toBe(false);
    expect(result.current?.h1['2026-12-01']).toBe(1);
  });

  it('asks for the full history straight away if the windows failed last time', () => {
    server.windows = Array(WINDOW_COUNT).fill(new Error('Could not find public function'));
    renderHook(() => useCloudLogs()).unmount();

    server.windows = windowsWith(undefined, undefined);
    const { rerender } = renderHook(() => useCloudLogs());
    expect(server.askedForAll).toBe(true);

    server.windows = windowsWith(OLD, NEW);
    rerender();
    expect(server.askedForAll).toBe(false);
    server.windows = windowsWith(undefined, undefined);
    renderHook(() => useCloudLogs());
    expect(server.askedForAll).toBe(false);
  });

  it('does not let the empty signed-out result stand in for logs that then fail', () => {
    server.windows = windowsWith([], []);
    const { result, rerender } = renderHook(() => useCloudLogs());
    expect(result.current).toEqual({});
    server.windows = windowsWith(OLD, new Error('boom'));
    server.all = new Error('boom');
    rerender();
    expect(result.current).toBeUndefined();
  });

  it('never reports partial logs when a window and the fallback both fail', () => {
    server.windows = windowsWith(new Error('boom'), NEW);
    server.all = new Error('boom');
    expect(renderHook(() => useCloudLogs()).result.current).toBeUndefined();
  });

  it('does not trust a full history long enough to have been cut short', () => {
    server.windows = Array(WINDOW_COUNT).fill(new Error('boom'));
    server.all = Array(8192).fill({ habitId: 'h1', date: '2026-12-01', value: 1 });
    expect(renderHook(() => useCloudLogs()).result.current).toBeUndefined();
  });

  it('keeps the last complete logs when a window fails later on', () => {
    server.windows = windowsWith(OLD, NEW);
    const { result, rerender } = renderHook(() => useCloudLogs());
    const complete = result.current;
    server.windows = windowsWith(new Error('boom'), NEW);
    rerender();
    expect(result.current).toEqual(complete);
  });
});

describe('reusing unchanged habits', () => {
  // The server re-sends a changed window in full, so nothing in it is the same object.
  const resend = (packed: PackedLogs) => JSON.parse(JSON.stringify(packed)) as PackedLogs;

  it('replaces only the habit that changed', () => {
    server.windows = windowsWith(OLD, [...NEW, ['h2', '2026-12-01', '1']]);
    const { result, rerender } = renderHook(() => useCloudLogs());
    const before = result.current!;

    server.windows = windowsWith(OLD, [...NEW, ['h2', '2026-12-01', '1,2']]);
    rerender();
    expect(result.current!.h1).toBe(before.h1);
    expect(result.current!.h2).toEqual({ '2021-05-01': 3, '2026-12-01': 1, '2026-12-02': 2 });
    expect(before.h2).toEqual({ '2021-05-01': 3, '2026-12-01': 1 });
  });

  it('always matches logs merged from scratch, whatever changes and in whichever window', () => {
    let seed = 1;
    const random = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
    // Each window covers its own days, as a day is only ever logged once per habit.
    let windows: PackedLogs[] = Array.from({ length: WINDOW_COUNT }, () => []);
    server.windows = windows;
    const live = renderHook(() => useCloudLogs());

    for (let step = 0; step < 300; step++) {
      windows = windows.slice();
      const at = random(WINDOW_COUNT);
      const habitId = `h${random(4)}`;
      windows[at] =
        random(20) === 0
          ? windows[at].filter((run) => run[0] !== habitId)
          : setPackedLog(resend(windows[at]), habitId, `20${10 + at}-01-0${1 + random(5)}`, random(3));
      server.windows = windows;
      live.rerender();
      expect(live.result.current).toEqual(renderHook(() => useCloudLogs()).result.current);
    }
  });
});

describe('optimistic updates', () => {
  function fakeStore(windows: PackedLogs[], rows?: any[]) {
    const results = new Map<string, { name: string; args: any; value: any }>();
    const set = (query: any, args: any, value: any) =>
      results.set(getFunctionName(query) + JSON.stringify(args), { name: getFunctionName(query), args, value });
    const name = (n: string) => n as any;
    logWindows(new Date()).forEach((args, i) => windows[i] && set(name('logs:getWindow'), args, windows[i]));
    if (rows) set(name('logs:get'), {}, rows);
    return {
      getQuery: (query: any, args: any) => results.get(getFunctionName(query) + JSON.stringify(args))?.value,
      setQuery: set,
      getAllQueries: (query: any) => [...results.values()].filter((r) => r.name === getFunctionName(query)),
      windows: () => [...results.values()].filter((r) => r.name === 'logs:getWindow').map((r) => r.value),
      rows: () => results.get('logs:get{}')?.value,
    };
  }
  const read = (store: ReturnType<typeof fakeStore>) => {
    server.windows = store.windows();
    return renderHook(() => useCloudLogs()).result.current;
  };

  it('changes an old log in the window that holds it and adds a new one to the last', () => {
    const store = fakeStore(windowsWith(OLD, NEW) as PackedLogs[]);
    toggleCloudLog(store, 'h1', '2021-05-02', 1);
    expect(store.windows()[WINDOW_COUNT - 1]).toBe(NEW);
    expect(read(store)?.h1).toEqual({ '2021-05-01': 1, '2026-12-01': 1 });

    const oldest = store.windows()[0];
    toggleCloudLog(store, 'h1', '2021-05-02', 1);
    expect(store.windows()[0]).toBe(oldest);
    expect(read(store)?.h1).toEqual({ '2021-05-01': 1, '2021-05-02': 1, '2026-12-01': 1 });
  });

  it('completes a partly done day, then clears it', () => {
    const store = fakeStore(windowsWith(OLD, NEW) as PackedLogs[]);
    toggleCloudLog(store, 'h2', '2021-05-01', 8);
    expect(read(store)?.h2).toEqual({ '2021-05-01': 8 });
    toggleCloudLog(store, 'h2', '2021-05-01', 8);
    expect(read(store)?.h2).toBeUndefined();
  });

  it('removes a deleted habit from every window', () => {
    const store = fakeStore(windowsWith(OLD, NEW) as PackedLogs[]);
    removeCloudLogs(store, 'h1');
    expect(read(store)).toEqual({ h2: { '2021-05-01': 3 } });
  });

  it('works on the full-history query too', () => {
    const store = fakeStore([], [{ habitId: 'h1', date: '2026-12-01', value: 1 }]);
    toggleCloudLog(store, 'h1', '2026-12-01', 1);
    toggleCloudLog(store, 'h2', '2026-12-01', 4);
    expect(store.rows()).toEqual([{ habitId: 'h2', date: '2026-12-01', value: 4 }]);
    removeCloudLogs(store, 'h2');
    expect(store.rows()).toEqual([]);
  });
});
