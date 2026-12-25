// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render } from '@testing-library/react';

const DUMBBELL = [['path', { d: 'M1 1' }]];
const KEY = 'habitool:icons:v1';
const disk = new Map<string, string>();
let respond: { resolve: (nodes: object) => void; reject: (err: Error) => void };

// Loads fresh copies of the modules, as a new launch would, with a set that arrives on demand.
async function launch() {
  vi.resetModules();
  vi.doMock('./storage', () => ({
    storage: { getItem: (key: string) => disk.get(key) ?? null, setItem: (key: string, value: string) => disk.set(key, value) },
  }));
  const set = new Promise<object>((resolve, reject) => { respond = { resolve, reject }; });
  vi.stubGlobal('fetch', () => set.then((nodes) => new Response(JSON.stringify(nodes))));
  const { HabitIcon } = await import('../components/HabitIcon');
  const lib = await import('./iconSet');
  const show = (name?: string) => render(<HabitIcon name={name} className="w-5" />).container;
  return { ...lib, show };
}

const settle = (check: () => void) => act(() => vi.waitFor(check));
const isDefault = (el: HTMLElement) => !!el.querySelector('svg.lucide-activity');

beforeEach(() => {
  disk.clear();
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('habit icons', () => {
  it('draws the default icon without the set', async () => {
    const { show } = await launch();
    expect(isDefault(show())).toBe(true);
    expect(isDefault(show('Activity'))).toBe(true);
  });

  it('fills in an unseen icon when the set arrives, then draws it at once on the next launch', async () => {
    let app = await launch();
    const card = app.show('Dumbbell');
    expect(card.querySelector('svg')).toBeNull();
    respond.resolve({ Dumbbell: DUMBBELL });
    await settle(() => expect(card.querySelector('path')?.getAttribute('d')).toBe('M1 1'));

    cleanup();
    app = await launch();
    expect(app.show('Dumbbell').querySelector('path')?.getAttribute('d')).toBe('M1 1');
  });

  it('shows unknown names as the default icon, at once on the next launch', async () => {
    let app = await launch();
    const card = app.show('constructor');
    respond.resolve({ Dumbbell: DUMBBELL });
    await settle(() => expect(isDefault(card)).toBe(true));

    cleanup();
    app = await launch();
    expect(isDefault(app.show('constructor'))).toBe(true);
  });

  it('replaces a saved shape that changed in a newer set', async () => {
    disk.set(KEY, JSON.stringify({ Dumbbell: [['path', { d: 'old' }]] }));
    const { show, loadIconSet } = await launch();
    const card = show('Dumbbell');
    expect(card.querySelector('path')?.getAttribute('d')).toBe('old');
    respond.resolve({ Dumbbell: DUMBBELL });
    await act(() => loadIconSet());
    expect(card.querySelector('path')?.getAttribute('d')).toBe('M1 1');
  });

  it('shows the default icon after a failed load, then loads on another try', async () => {
    disk.set(KEY, '{broken');
    const { show, loadIconSet } = await launch();
    const card = show('Dumbbell');
    respond.reject(new Error('offline'));
    await settle(() => expect(isDefault(card)).toBe(true));

    vi.stubGlobal('fetch', async () => new Response(JSON.stringify({ Dumbbell: DUMBBELL })));
    await act(() => loadIconSet());
    expect(card.querySelector('path')?.getAttribute('d')).toBe('M1 1');
  });

  it('holds the first render only for habits without saved icons', async () => {
    let app = await launch();
    expect(app.firstLaunchIcons()).toBeNull();

    disk.set('habits', '[{"icon":"Dumbbell"}]');
    app = await launch();
    const wait = app.firstLaunchIcons();
    expect(wait).not.toBeNull();
    respond.resolve({ Dumbbell: DUMBBELL });
    await wait;
    expect(app.show('Dumbbell').querySelector('path')).not.toBeNull();

    app = await launch();
    expect(app.firstLaunchIcons()).toBeNull();
  });
});

describe('icon-nodes plugin', () => {
  it('provides real lucide shapes', async () => {
    const { default: url } = await import('virtual:icon-nodes-url');
    const nodes = await (await fetch(url)).json();
    expect(Object.keys(nodes).length).toBeGreaterThan(1000);
    expect(nodes.Dumbbell[0][0]).toBe('path');
    expect(nodes.Dumbbell[0][1].d).toMatch(/^M/);
  });
});
