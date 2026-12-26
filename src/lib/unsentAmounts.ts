import { storage } from './storage';

/**
 * Typed amounts the server hasn't confirmed yet, kept on the device so that closing the
 * app before they arrive doesn't lose them. The next launch sends whatever is left.
 */
const KEY = 'habitool:unsentAmounts:v1';

type UnsentAmounts = Record<string, Record<string, number>>;

export function readUnsentAmounts(): UnsentAmounts {
  try {
    return JSON.parse(storage.getItem(KEY) ?? '{}') ?? {};
  } catch {
    return {};
  }
}

function write(amounts: UnsentAmounts) {
  try {
    storage.setItem(KEY, JSON.stringify(amounts));
  } catch {
    // Storage is full. The amount is still sent if the app stays open.
  }
}

export function keepUnsentAmount(habitId: string, date: string, value: number) {
  const amounts = readUnsentAmounts();
  write({ ...amounts, [habitId]: { ...amounts[habitId], [date]: value } });
}

/** With `value`, forgets the amount only if it hasn't been changed since. */
export function forgetUnsentAmount(habitId: string, date: string, value?: number) {
  const amounts = readUnsentAmounts();
  const kept = amounts[habitId]?.[date];
  if (kept === undefined || (value !== undefined && kept !== value)) return;
  delete amounts[habitId][date];
  if (Object.keys(amounts[habitId]).length === 0) delete amounts[habitId];
  write(amounts);
}

export function forgetAllUnsentAmounts() {
  storage.removeItem(KEY);
}
