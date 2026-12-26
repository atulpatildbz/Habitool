import { describe, expect, it } from 'vitest';
import { packLogs, setPackedLog, unpackLogs } from '../../convex/packedLogs';

const log = (habitId: string, date: string, value = 1) => ({ habitId, date, value });

describe('packedLogs', () => {
  it('round-trips gaps, fractions, month and leap-day edges, and backfilled dates', () => {
    const packed = packLogs([
      log('a', '2028-03-01', 8),
      log('b', '2026-12-31', 2.5),
      log('a', '2028-02-28'),
      log('a', '2028-02-29', 0),
      log('b', '2027-01-03'),
      log('a', '1999-01-01'),
    ]);
    expect(unpackLogs(packed)).toEqual({
      a: { '1999-01-01': 1, '2028-02-28': 1, '2028-02-29': 0, '2028-03-01': 8 },
      b: { '2026-12-31': 2.5, '2027-01-03': 1 },
    });
    expect(packed).toContainEqual(['b', '2026-12-31', '2.5,,,1']);
  });

  it('keeps dates it cannot do arithmetic on, and does not pad out long gaps', () => {
    const logs = [log('a', '2026-1-5'), log('a', '2026-02-31', 2), log('a', 'nonsense', 3), log('a', '2026-01-01', 4), log('a', '9999-12-31', 5)];
    const packed = packLogs(logs);
    expect(unpackLogs(packed)).toEqual({
      a: { '2026-1-5': 1, '2026-02-31': 2, nonsense: 3, '2026-01-01': 4, '9999-12-31': 5 },
    });
    expect(JSON.stringify(packed).length).toBeLessThan(200);
  });

  it('lets the later of two logs for the same day win, and clears both', () => {
    const packed = packLogs([log('a', '2026-01-01', 1), log('a', '2026-01-02', 5), log('a', '2026-01-02', 7)]);
    expect(unpackLogs(packed)).toEqual({ a: { '2026-01-01': 1, '2026-01-02': 7 } });
    expect(unpackLogs(setPackedLog(packed, 'a', '2026-01-02', 0))).toEqual({ a: { '2026-01-01': 1 } });
  });

  it('matches a plain map over random edits', () => {
    let seed = 1;
    const random = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
    let packed = packLogs([]);
    const expected: Record<string, number> = {};
    for (let i = 0; i < 2000; i++) {
      const habitId = `h${random(3)}`;
      const date = new Date(Date.UTC(2026, 0, 1 + random(120))).toISOString().slice(0, 10);
      const value = random(4);
      packed = setPackedLog(packed, habitId, date, value);
      if (value > 0) expected[`${habitId}|${date}`] = value;
      else delete expected[`${habitId}|${date}`];
      // Re-pack now and then, as the server does after each change.
      if (i % 50 === 0) {
        packed = packLogs(Object.entries(expected).map(([key, v]) => log(key.split('|')[0], key.split('|')[1], v)));
      }
    }
    const actual = Object.entries(unpackLogs(packed)).flatMap(([h, days]) => Object.entries(days).map(([d, v]) => [`${h}|${d}`, v]));
    expect(Object.fromEntries(actual)).toEqual(expected);
  });
});
