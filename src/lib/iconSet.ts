import { useSyncExternalStore } from 'react';
import type { IconNode } from 'lucide-react';
import iconNodesUrl from 'virtual:icon-nodes-url';
import { storage } from './storage';

/**
 * The full icon set is large, so it loads after first paint. The shapes of icons in use are saved
 * on the device, so later launches draw them immediately without waiting for the set.
 */
type IconMap = Map<string, IconNode>;

export const SAVED_ICONS_KEY = 'habitool:icons:v1';
/** Shape for a name the set doesn't have; drawn as the default icon. */
export const UNKNOWN_ICON: IconNode = [];

const FIRST_LAUNCH_WAIT_MS = 1000;

let iconSet: IconMap | null = null;
let loading: Promise<void> | null = null;
let failed = false;
let retryTimer: ReturnType<typeof setTimeout> | undefined;
let retryDelay = 5000;
const saved = readSaved();
const listeners = new Set<() => void>();

function readSaved(): IconMap {
  try {
    return new Map(Object.entries(JSON.parse(storage.getItem(SAVED_ICONS_KEY) ?? '{}')));
  } catch {
    return new Map();
  }
}

function writeSaved() {
  try {
    storage.setItem(SAVED_ICONS_KEY, JSON.stringify(Object.fromEntries(saved)));
  } catch {
    // Storage is full: the icons load with the full set next time.
  }
}

function notify() {
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

const fromSet = (name: string) => iconSet!.get(name) ?? UNKNOWN_ICON;

async function fetchIconSet(): Promise<IconMap> {
  const res = await fetch(iconNodesUrl);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return new Map(Object.entries((await res.json()) as Record<string, IconNode>));
}

/** Loads the full set once. After a failure it retries by itself, and any new call retries at once. */
export function loadIconSet(): Promise<void> {
  loading ??= fetchIconSet().then(
    (icons) => {
      clearTimeout(retryTimer);
      iconSet = icons;
      // Pick up shapes that changed in a newer icon set.
      for (const [name, node] of saved) {
        if (JSON.stringify(node) !== JSON.stringify(fromSet(name))) saved.set(name, fromSet(name));
      }
      writeSaved();
      notify();
    },
    (err) => {
      console.error('Failed to load icons', err);
      loading = null;
      failed = true;
      clearTimeout(retryTimer);
      retryTimer = setTimeout(loadIconSet, retryDelay);
      retryDelay *= 2;
      window.addEventListener('online', loadIconSet, { once: true });
      notify();
    },
  );
  return loading;
}

/** Loads the set once the browser is idle, so the form can open with its icons ready. */
export function preloadIconSet() {
  if (window.requestIdleCallback) window.requestIdleCallback(() => loadIconSet());
  else setTimeout(loadIconSet, 200);
}

/**
 * The first launch after upgrading has habits but no saved icons. The set is normally already on
 * the device, so wait briefly for it rather than show the habits without icons.
 */
export function firstLaunchIcons(): Promise<unknown> | null {
  if (storage.getItem(SAVED_ICONS_KEY)) return null;
  const hasHabits = (storage.getItem('habits') ?? '[]') !== '[]' || !!storage.getItem('habitool:cloudCache:v1');
  if (!hasHabits) return null;
  return Promise.race([loadIconSet(), new Promise((resolve) => setTimeout(resolve, FIRST_LAUNCH_WAIT_MS))]);
}

/** Saves the shape of an icon in use, or starts loading the set if the shape isn't known yet. */
export function rememberIcon(name: string) {
  if (saved.has(name)) return;
  if (!iconSet) {
    if (!failed) loadIconSet();
    return;
  }
  saved.set(name, fromSet(name));
  writeSaved();
}

/** An icon's shape, or null while it is still loading. */
export function useIconNode(name: string): IconNode | null {
  return useSyncExternalStore(subscribe, () =>
    saved.get(name) ?? (iconSet ? fromSet(name) : failed ? UNKNOWN_ICON : null));
}

export function useIconSet(): IconMap | 'loading' | 'failed' {
  return useSyncExternalStore(subscribe, () => iconSet ?? (failed && !loading ? 'failed' : 'loading'));
}
