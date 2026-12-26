import { describe, it, expect, vi } from 'vitest';
import {
  applyOps,
  replayOps,
  resolveToggleValue,
  type BufferedOp,
  type Snapshot,
  type CloudMutations,
} from './cloudHabitBuffer';

const DATE = new Date('2026-05-30T00:00:00');
const DATE_STR = '2026-05-30';

function snapshot(partial: Partial<Snapshot> = {}): Snapshot {
  return { habits: partial.habits ?? [], logs: partial.logs ?? {} };
}

function habit(id: string, name = id): Snapshot['habits'][number] {
  return { id, name, color: '#000', icon: 'star', target: 1, createdAt: '2026-01-01T00:00:00.000Z' };
}

function setLog(value: number, habitId = 'h1'): BufferedOp {
  return { kind: 'setLog', habitId, date: DATE, dateStr: DATE_STR, value };
}

describe('applyOps — projecting buffered taps onto the cached snapshot', () => {
  it('adds a habit optimistically with its temp id', () => {
    const result = applyOps(snapshot(), [
      { kind: 'add', tempId: 'temp-1', name: 'Run', color: '#f00', icon: 'run', target: 2 },
    ]);
    expect(result.habits.map((h) => h.id)).toEqual(['temp-1']);
    expect(result.habits[0]).toMatchObject({ name: 'Run', target: 2 });
  });

  it('applies updates to the matching habit only', () => {
    const result = applyOps(snapshot({ habits: [habit('h1', 'Old'), habit('h2', 'Keep')] }), [
      { kind: 'update', id: 'h1', updates: { name: 'New' } },
    ]);
    expect(result.habits.find((h) => h.id === 'h1')?.name).toBe('New');
    expect(result.habits.find((h) => h.id === 'h2')?.name).toBe('Keep');
  });

  it('removes a habit and its logs on delete', () => {
    const base = snapshot({ habits: [habit('h1')], logs: { h1: { [DATE_STR]: 1 } } });
    const result = applyOps(base, [{ kind: 'delete', id: 'h1' }]);
    expect(result.habits).toEqual([]);
    expect(result.logs.h1).toBeUndefined();
  });

  it('sets and clears a log value', () => {
    const set = applyOps(snapshot({ habits: [habit('h1')] }), [setLog(3)]);
    expect(set.logs.h1[DATE_STR]).toBe(3);

    const cleared = applyOps(snapshot({ habits: [habit('h1')], logs: { h1: { [DATE_STR]: 3 } } }), [setLog(0)]);
    expect(cleared.logs.h1?.[DATE_STR]).toBeUndefined();
  });

  it('does not mutate the input snapshot', () => {
    const base = snapshot({ habits: [habit('h1')], logs: { h1: { [DATE_STR]: 1 } } });
    const frozen = JSON.stringify(base);
    applyOps(base, [setLog(5), { kind: 'delete', id: 'h1' }]);
    expect(JSON.stringify(base)).toBe(frozen);
  });

  it('never writes to the snapshot, whatever the op order', () => {
    const base = snapshot({
      habits: [habit('h1'), habit('h2')],
      logs: { h1: { [DATE_STR]: 1, '2026-05-29': 1 }, h2: { [DATE_STR]: 2 } },
    });
    // Frozen objects throw on write, so any missed copy fails here.
    Object.values(base.logs).forEach(Object.freeze);
    base.habits.forEach(Object.freeze);
    [base, base.logs, base.habits].forEach(Object.freeze);

    const result = applyOps(base, [
      setLog(5),
      setLog(0),
      setLog(4, 'h2'),
      { kind: 'update', id: 'h2', updates: { name: 'New' } },
      { kind: 'delete', id: 'h2' },
      { kind: 'add', tempId: 't1', name: 'Run', color: '#f00', icon: 'run', target: 1 },
      setLog(1, 't1'),
    ]);

    expect(result.habits.map((h) => h.id)).toEqual(['h1', 't1']);
    expect(result.logs).toEqual({ h1: { '2026-05-29': 1 }, t1: { [DATE_STR]: 1 } });
  });

  it('keeps the identity of habits and logs no op touched', () => {
    const base = snapshot({
      habits: [habit('h1'), habit('h2'), habit('h3')],
      logs: { h1: { [DATE_STR]: 1 }, h2: { [DATE_STR]: 1 }, h3: { [DATE_STR]: 1 } },
    });
    const result = applyOps(base, [
      setLog(2),
      { kind: 'update', id: 'h1', updates: { name: 'New' } },
      { kind: 'delete', id: 'h3' },
    ]);
    expect(result.logs.h1).not.toBe(base.logs.h1);
    expect(result.logs.h2).toBe(base.logs.h2);
    expect(result.habits.find((h) => h.id === 'h2')).toBe(base.habits[1]);
  });

  it('does not bring back old logs when a habit is logged after its delete', () => {
    const base = snapshot({ habits: [habit('h1')], logs: { h1: { '2026-05-29': 1 } } });
    const result = applyOps(base, [setLog(1), { kind: 'delete', id: 'h1' }, setLog(3)]);
    expect(result.logs.h1).toEqual({ [DATE_STR]: 3 });
    expect(base.logs.h1).toEqual({ '2026-05-29': 1 });
  });

  it('copies each tapped habit once however long the op list is', () => {
    let reads = 0;
    const h1 = new Proxy<Record<string, number>>({ '2026-05-29': 1 }, {
      ownKeys: (target) => { reads += 1; return Reflect.ownKeys(target); },
    });
    const ops = Array.from({ length: 501 }, (_, i) => setLog(i % 2 ? 0 : 1));
    const result = applyOps(snapshot({ habits: [habit('h1')], logs: { h1 } }), ops);
    expect(result.logs.h1).toEqual({ '2026-05-29': 1, [DATE_STR]: 1 });
    expect(reads).toBe(1);
  });
});

describe('resolveToggleValue + double-tap correctness', () => {
  it('toggles an empty day up to target', () => {
    expect(resolveToggleValue(snapshot(), 'h1', DATE_STR, 1)).toBe(1);
  });

  it('toggles a completed day back to zero', () => {
    const proj = snapshot({ logs: { h1: { [DATE_STR]: 1 } } });
    expect(resolveToggleValue(proj, 'h1', DATE_STR, 1)).toBe(0);
  });

  it('two rapid toggles net back to zero when each resolves against prior ops', () => {
    const base = snapshot({ habits: [habit('h1')] });
    let ops: BufferedOp[] = [];

    // First tap: resolve against base+ops, append.
    let value = resolveToggleValue(applyOps(base, ops), 'h1', DATE_STR, 1);
    ops = [...ops, setLog(value)];
    expect(value).toBe(1);

    // Second tap (before any re-render): must resolve against the *projected* state,
    // not the stale snapshot, or it would set 1 again instead of clearing.
    value = resolveToggleValue(applyOps(base, ops), 'h1', DATE_STR, 1);
    ops = [...ops, setLog(value)];
    expect(value).toBe(0);

    expect(applyOps(base, ops).logs.h1?.[DATE_STR]).toBeUndefined();
  });
});

describe('replayOps — flushing buffered ops to Convex once authenticated', () => {
  function spyCloud(): CloudMutations & { calls: string[] } {
    const calls: string[] = [];
    return {
      calls,
      addHabit: vi.fn((name) => calls.push(`add:${name}`)),
      updateHabit: vi.fn((id) => calls.push(`update:${id}`)),
      deleteHabit: vi.fn((id) => calls.push(`delete:${id}`)),
      updateHabitDate: vi.fn((habitId, _date, value) => calls.push(`setLog:${habitId}:${value}`)),
    };
  }

  it('replays each op through the matching mutation, in order', () => {
    const cloud = spyCloud();
    replayOps(
      [
        { kind: 'add', tempId: 't', name: 'Run', color: '#0', icon: 'r', target: 1 },
        { kind: 'update', id: 'h1', updates: { name: 'X' } },
        setLog(2, 'h1'),
        { kind: 'delete', id: 'h2' },
      ],
      cloud,
    );
    expect(cloud.calls).toEqual(['add:Run', 'update:h1', 'setLog:h1:2', 'delete:h2']);
  });

  it('replays toggles as absolute setLog values — never as relative toggles (no double-apply)', () => {
    const cloud = spyCloud();
    // A toggle-on then toggle-off resolves to setLog(1) then setLog(0).
    replayOps([setLog(1), setLog(0)], cloud);
    expect(cloud.updateHabitDate).toHaveBeenCalledTimes(2);
    expect(cloud.calls).toEqual(['setLog:h1:1', 'setLog:h1:0']);
  });

  it('continues past a failing op instead of aborting the rest', () => {
    const cloud = spyCloud();
    (cloud.updateHabit as ReturnType<typeof vi.fn>).mockImplementationOnce(() => {
      throw new Error('not authenticated');
    });
    replayOps([{ kind: 'update', id: 'boom', updates: {} }, setLog(1, 'h1')], cloud);
    // The setLog still ran despite the update throwing.
    expect(cloud.calls).toEqual(['setLog:h1:1']);
  });
});
