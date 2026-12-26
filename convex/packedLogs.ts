// Wire format of `logs.getWindow`, shared by the server and the client.

/**
 * Runs of logged days: `[habitId, firstDate, "1,,8"]` has one comma-separated slot per
 * calendar day starting at `firstDate`, left empty when that day has no log. A habit can
 * have several runs; if they overlap, the later run wins.
 */
export type PackedLogs = [habitId: string, firstDate: string, slots: string][];

const DAY_MS = 86_400_000;
// Start a new run rather than spelling out a long stretch of empty slots.
const MAX_GAP_DAYS = 31;

const toDate = (day: number) => new Date(day * DAY_MS).toISOString().slice(0, 10);

/** Days since the epoch, or NaN for anything that isn't a plain yyyy-MM-dd date. */
function toDay(date: string) {
  const day = Date.parse(date) / DAY_MS;
  return !Number.isNaN(day) && toDate(day) === date ? day : NaN;
}

export function packLogs(logs: { habitId: string; date: string; value: number }[]): PackedLogs {
  const runs: { habitId: string; firstDate: string; lastDay: number; slots: (number | "")[] }[] = [];
  const latestRun = new Map<string, (typeof runs)[number]>();
  // The sort is stable, so logs that share a date stay in the order they were given.
  const byDate = [...logs].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  let day = NaN;
  let dayOf = "";
  for (const { habitId, date, value } of byDate) {
    // Parsing dates is the slow part, and many habits share each one.
    if (date !== dayOf) [day, dayOf] = [toDay(date), date];
    const run = latestRun.get(habitId);
    const gap = run ? day - run.lastDay : NaN;
    if (run && gap >= 1 && gap <= MAX_GAP_DAYS) {
      for (let i = 1; i < gap; i++) run.slots.push("");
      run.slots.push(value);
      run.lastDay = day;
    } else {
      const started = { habitId, firstDate: date, lastDay: day, slots: [value] };
      runs.push(started);
      latestRun.set(habitId, started);
    }
  }
  return runs.map((run) => [run.habitId, run.firstDate, run.slots.join(",")]);
}

export function unpackLogs(packed: PackedLogs) {
  const logs: Record<string, Record<string, number>> = {};
  for (const [habitId, firstDate, slots] of packed) {
    const firstDay = toDay(firstDate);
    slots.split(",").forEach((slot, i) => {
      if (slot === "") return;
      (logs[habitId] ??= {})[i === 0 ? firstDate : toDate(firstDay + i)] = Number(slot);
    });
  }
  return logs;
}

/** Copy of `packed` with one day set; a value of 0 or less clears it. */
export function setPackedLog(packed: PackedLogs, habitId: string, date: string, value: number): PackedLogs {
  const next = packed.map((run): PackedLogs[number] => {
    if (run[0] !== habitId) return run;
    const slots = run[2].split(",");
    const index = run[1] === date ? 0 : toDay(date) - toDay(run[1]);
    if (!slots[index]) return run;
    slots[index] = "";
    return [habitId, run[1], slots.join(",")];
  });
  if (value > 0) next.push([habitId, date, String(value)]);
  return next;
}
