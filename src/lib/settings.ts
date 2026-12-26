import { useSyncExternalStore } from 'react';
import { storage } from './storage';

export const THEMES = ['system', 'light', 'dark'] as const;
export const RECENT_DAY_OPTIONS = [2, 3, 4, 5, 6, 7] as const;

export type Theme = (typeof THEMES)[number];
export type RecentDayOption = (typeof RECENT_DAY_OPTIONS)[number];
export type GraphViewMode = 'year' | 'recent';

export interface Settings {
  theme: Theme;
  graphViewMode: GraphViewMode;
  recentDays: RecentDayOption;
}

const SETTINGS_KEY = 'habitool:settings:v1';

/** Anything missing or unrecognized, such as a value saved by a newer version, falls back to its default. */
function loadSettings(): Settings {
  let saved: Partial<Record<keyof Settings, unknown>> | null = null;
  try {
    saved = JSON.parse(storage.getItem(SETTINGS_KEY) ?? 'null');
  } catch {
    // Not JSON.
  }
  return {
    theme: THEMES.find((theme) => theme === saved?.theme) ?? 'system',
    graphViewMode: saved?.graphViewMode === 'recent' ? 'recent' : 'year',
    recentDays: RECENT_DAY_OPTIONS.find((days) => days === saved?.recentDays) ?? 5,
  };
}

let settings = loadSettings();
const listeners = new Set<() => void>();

const systemDark = window.matchMedia('(prefers-color-scheme: dark)');

function applyTheme() {
  const dark = settings.theme === 'system' ? systemDark.matches : settings.theme === 'dark';
  document.documentElement.classList.toggle('dark', dark);
}

/** Call before the first render, so the page never flashes the wrong theme. */
export function startTheme() {
  applyTheme();
  systemDark.addEventListener('change', applyTheme);
}

export function updateSettings(changes: Partial<Settings>) {
  settings = { ...settings, ...changes };
  applyTheme();
  listeners.forEach((listener) => listener());
  try {
    storage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Storage is full: the change still applies until the app is closed.
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

export const useSettings = () => useSyncExternalStore(subscribe, () => settings);
