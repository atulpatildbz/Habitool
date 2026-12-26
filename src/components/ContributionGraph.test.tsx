// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { format } from 'date-fns';
import { ContributionGraph } from './ContributionGraph';

const habit = { id: 'h', name: 'Read', color: '#ef4444', createdAt: '2025-01-01T00:00:00.000Z', target: 2 };
const logs = { '2026-03-11': 1, '2026-03-10': 2 };

let toggled: string[];
let scrollNear: (isIntersecting: boolean) => void;
const onToggleDate = (date: Date) => toggled.push(format(date, 'yyyy-MM-dd'));

const dayButtons = () => screen.queryAllByRole('button');
const showButtons = () => act(() => {
  scrollNear(true);
  vi.advanceTimersByTime(1000);
});
const press = (key: string) => fireEvent.keyDown(document.activeElement!, { key });
const focusedDay = () => document.activeElement!.getAttribute('title');

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 2, 11, 12)); // a Wednesday
  vi.stubGlobal('IntersectionObserver', class {
    constructor(callback: (entries: { isIntersecting: boolean }[]) => void) {
      scrollNear = (isIntersecting) => callback([{ isIntersecting }]);
    }
    observe() {}
    disconnect() {}
  });
  toggled = [];
  render(<ContributionGraph habit={habit} logs={logs} onToggleDate={onToggleDate} />);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('ContributionGraph', () => {
  it('starts as a picture and gets a button per day once it is near the screen', () => {
    act(() => { vi.advanceTimersByTime(5000); });
    expect(document.querySelector('svg')).toBeTruthy();
    expect(dayButtons()).toHaveLength(0);

    showButtons();
    expect(document.querySelector('svg')).toBeNull();
    expect(dayButtons()).toHaveLength(371);
    fireEvent.click(screen.getByTitle('Mar 10, 2026: 2 / 2'));
    expect(toggled).toEqual(['2026-03-10']);
  });

  it('skips the buttons when it scrolls away again before the browser is idle', () => {
    act(() => {
      scrollNear(true);
      scrollNear(false);
      vi.advanceTimersByTime(5000);
    });
    expect(dayButtons()).toHaveLength(0);
  });

  it('goes back to a picture when it scrolls away, unless focus is inside', () => {
    showButtons();
    act(() => screen.getByTitle('Mar 11, 2026: 1 / 2').focus());
    act(() => scrollNear(false));
    expect(dayButtons()).toHaveLength(371);

    act(() => (document.activeElement as HTMLElement).blur());
    act(() => scrollNear(false));
    expect(dayButtons()).toHaveLength(0);
    expect(document.querySelector('svg')).toBeTruthy();
  });

  it('gets its buttons right away when a pointer reaches the picture', () => {
    fireEvent.pointerEnter(document.querySelector('svg')!.parentElement!);
    expect(dayButtons()).toHaveLength(371);
  });

  it('is one Tab stop, with arrow keys moving by day and week up to today', () => {
    showButtons();
    expect(dayButtons().filter((b) => b.tabIndex === 0).map((b) => b.title)).toEqual(['Mar 11, 2026: 1 / 2']);
    act(() => screen.getByTitle('Mar 11, 2026: 1 / 2').focus());
    press('ArrowRight');
    press('ArrowDown');
    expect(focusedDay()).toBe('Mar 11, 2026: 1 / 2');
    press('ArrowUp');
    expect(focusedDay()).toBe('Mar 10, 2026: 2 / 2');
    press('ArrowLeft');
    expect(focusedDay()).toBe('Mar 3, 2026: 0 / 2');
  });

  it('moves on to the new day while the app stays open', () => {
    showButtons();
    vi.setSystemTime(new Date(2026, 2, 15, 0, 1)); // Sunday: a new week starts
    act(() => { vi.advanceTimersByTime(60_000); });
    expect((screen.getByTitle('Mar 15, 2026: 0 / 2') as HTMLButtonElement).disabled).toBe(false);
  });
});
