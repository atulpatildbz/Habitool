// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { format } from 'date-fns';
import { ContributionGraph } from './ContributionGraph';

const habit = { id: 'h', name: 'Read', color: '#ef4444', createdAt: '2025-01-01T00:00:00.000Z', target: 2 };
const logs = { '2026-03-11': 1, '2026-03-10': 2 };

let toggled: string[];
const onToggleDate = (date: Date) => toggled.push(format(date, 'yyyy-MM-dd'));

// jsdom has no layout, so the graph's top-left corner is at 0,0. Cells are 12px, 16px apart.
const clickAt = (x: number, y: number, downX = x, downY = y, pointerType = 'mouse') => {
  const surface = document.querySelector('svg')!.parentElement!;
  fireEvent.pointerDown(surface, { clientX: downX, clientY: downY, pointerType });
  fireEvent.click(surface, { clientX: Math.round(x), clientY: Math.round(y) });
};
const touchAt = (x: number, y: number, downX = x, downY = y) => clickAt(x, y, downX, downY, 'touch');
const press = (key: string) => fireEvent.keyDown(document.activeElement!, { key });
const focusedDay = () => document.activeElement!.getAttribute('title');

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 2, 11, 12)); // a Wednesday
  toggled = [];
  render(<ContributionGraph habit={habit} logs={logs} onToggleDate={onToggleDate} />);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('ContributionGraph', () => {
  it('toggles exactly the day under the pointer', () => {
    clickAt(52 * 16 + 6, 3 * 16 + 6);
    clickAt(51 * 16 + 6, 6 * 16 + 6);
    clickAt(6, 6);
    expect(toggled).toEqual(['2026-03-11', '2026-03-07', '2025-03-09']);
  });

  it('ignores mouse clicks in gaps or on future days, and presses that end on another day', () => {
    clickAt(51 * 16 + 14, 6);
    clickAt(51 * 16 + 6, 14);
    clickAt(52 * 16 + 6, 4 * 16 + 6);
    clickAt(50 * 16 + 6, 6, 51 * 16 + 6, 6);
    expect(toggled).toEqual([]);
  });

  it('gives a touch in a gap to the nearest day', () => {
    touchAt(50 * 16 + 13.6, 6);
    touchAt(50 * 16 + 14.4, 6);
    touchAt(50 * 16 + 6, 13.6);
    touchAt(50 * 16 + 6, 14.4);
    touchAt(-8, -8);
    expect(toggled).toEqual(['2026-02-22', '2026-03-01', '2026-02-22', '2026-02-23', '2025-03-09']);
  });

  it('never gives a touch to a future day, a far away day or a day the finger slid off', () => {
    touchAt(52 * 16 + 6, 3 * 16 + 13); // today's half of the gap
    expect(toggled).toEqual(['2026-03-11']);
    touchAt(52 * 16 + 6, 3 * 16 + 15); // the future day's half
    touchAt(52 * 16 + 6, 6 * 16 + 14);
    touchAt(6, -10);
    touchAt(-10, 6);
    touchAt(50 * 16 + 18, 6, 50 * 16 + 6, 6);
    expect(toggled).toEqual(['2026-03-11']);
  });

  it('moves focus by day and week with the arrow keys and stops at today', () => {
    act(() => screen.getByTitle('Mar 11, 2026: 1 / 2').focus());
    press('ArrowRight');
    press('ArrowDown');
    expect(focusedDay()).toBe('Mar 11, 2026: 1 / 2');
    press('ArrowUp');
    expect(focusedDay()).toBe('Mar 10, 2026: 2 / 2');
    expect(document.activeElement!.getAttribute('aria-pressed')).toBe('true');
    press('ArrowLeft');
    expect(focusedDay()).toBe('Mar 3, 2026: 0 / 2');
    fireEvent.click(document.activeElement!);
    expect(toggled).toEqual(['2026-03-03']);
  });

  it('announces the day reached with the step buttons', () => {
    fireEvent.click(screen.getByText('Previous day'));
    expect(screen.getByRole('status').textContent).toBe('Mar 10, 2026: 2 / 2, done');
    fireEvent.click(screen.getByTitle('Mar 10, 2026: 2 / 2'));
    expect(toggled).toEqual(['2026-03-10']);
  });

  it('moves on to the new day while the app stays open', () => {
    vi.setSystemTime(new Date(2026, 2, 15, 0, 1)); // Sunday: a new week starts
    act(() => { vi.advanceTimersByTime(60_000); });
    expect(screen.getByTitle('Mar 15, 2026: 0 / 2')).toBeTruthy();
    clickAt(52 * 16 + 6, 6);
    expect(toggled).toEqual(['2026-03-15']);
  });
});
