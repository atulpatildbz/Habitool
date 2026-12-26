import { describe, expect, it } from 'vitest';
import { reuseUnchangedHabitLogs } from './reuseUnchanged';

describe('reuseUnchangedHabitLogs', () => {
  it('keeps identity for unchanged habits and swaps changed ones', () => {
    const prev = { a: { '2026-01-01': 1 }, b: { '2026-01-01': 1 } };
    const next = { a: { '2026-01-01': 1 }, b: { '2026-01-01': 1, '2026-01-02': 1 } };
    const out = reuseUnchangedHabitLogs(prev, next);
    expect(out.a).toBe(prev.a);
    expect(out.b).toBe(next.b);
  });

  it('drops habits that disappeared', () => {
    const out = reuseUnchangedHabitLogs({ a: { x: 1 }, b: { x: 1 } }, { a: { x: 1 } });
    expect(Object.keys(out)).toEqual(['a']);
  });

  it('returns the previous object when nothing changed', () => {
    const prev = { a: { x: 1 }, b: { x: 1 } };
    expect(reuseUnchangedHabitLogs(prev, { a: { x: 1 }, b: { x: 1 } })).toBe(prev);
    expect(reuseUnchangedHabitLogs(prev, { a: { x: 1 } })).not.toBe(prev);
  });
});
