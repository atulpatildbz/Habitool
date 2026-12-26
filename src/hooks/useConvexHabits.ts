import { useQuery, useMutation } from "convex/react";
import { useEffect, useMemo, useRef, useState } from "react";
// @ts-ignore
import { api } from "../../convex/_generated/api";
import { format } from "date-fns";
import { Habit, HabitLog } from "./types";
import { useStableHabitLogs } from "./reuseUnchanged";
import { forgetUnsentAmount } from "../lib/unsentAmounts";
import { removeCloudLogs, toggleCloudLog, useCloudLogs } from "./useCloudLogs";

const LOG_UPDATE_DEBOUNCE_MS = 350;
// Prefix for ids of habits that exist only in Convex's optimistic layer. They can't be
// sent to the server (they aren't valid document ids) until the real insert lands.
const OPTIMISTIC_ID_PREFIX = "optimistic:";

const NO_LOGS: HabitLog = {};

const isOptimisticId = (id: string) => id.startsWith(OPTIMISTIC_ID_PREFIX);

function logKey(habitId: string, date: string) {
  return `${habitId}|${date}`;
}

export function useConvexHabits() {
  const habitsResult = useQuery(api.habits.get);
  const logsResult = useCloudLogs();
  // `undefined` means the subscription hasn't resolved yet; `[]` means loaded-empty.
  const loaded = habitsResult !== undefined && logsResult !== undefined;
  const serverLogs = logsResult ?? NO_LOGS;
  const [pendingLogValues, setPendingLogValues] = useState<Record<string, number>>({});
  const pendingTimersRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({});

  const habits: Habit[] = useMemo(
    () =>
      (habitsResult || []).map((h: any) => ({
        id: h._id,
        name: h.name,
        color: h.color,
        icon: h.icon,
        target: h.target,
        streakGoal: h.streakGoal,
        createdAt: new Date(h._creationTime).toISOString(),
      })),
    [habitsResult],
  );

  const mergedLogs: HabitLog = useMemo(() => {
    // Only habits with a pending value are copied; the rest are shared with `serverLogs`.
    const merged: HabitLog = { ...serverLogs };

    for (const key in pendingLogValues) {
      const value = pendingLogValues[key];
      const [habitId, date] = key.split("|");
      if (!habitId || !date) continue;
      if (!merged[habitId] || merged[habitId] === serverLogs[habitId]) merged[habitId] = { ...merged[habitId] };

      if (value <= 0) {
        delete merged[habitId][date];
        if (Object.keys(merged[habitId]).length === 0) {
          delete merged[habitId];
        }
      } else {
        merged[habitId][date] = value;
      }
    }

    return merged;
  }, [pendingLogValues, serverLogs]);
  const logs = useStableHabitLogs(mergedLogs);

  // Optimistic updates make taps render instantly instead of waiting for the server
  // round-trip; Convex rolls them back automatically if the mutation fails.
  const createHabitRaw = useMutation(api.habits.create);
  const updateHabitRaw = useMutation(api.habits.update);
  const deleteHabitRaw = useMutation(api.habits.remove);
  const toggleLogRaw = useMutation(api.logs.toggle);
  const updateLog = useMutation(api.logs.update);

  const createHabit = useMemo(
    () =>
      createHabitRaw.withOptimisticUpdate((store: any, args: any) => {
        const current = store.getQuery(api.habits.get, {});
        if (current === undefined) return;
        store.setQuery(api.habits.get, {}, [
          ...current,
          { ...args, _id: `${OPTIMISTIC_ID_PREFIX}${crypto.randomUUID()}`, _creationTime: Date.now(), userId: "" },
        ]);
      }),
    [createHabitRaw],
  );

  const updateHabitMut = useMemo(
    () =>
      updateHabitRaw.withOptimisticUpdate((store: any, { id, ...updates }: any) => {
        const current = store.getQuery(api.habits.get, {});
        if (current === undefined) return;
        store.setQuery(api.habits.get, {}, current.map((h: any) => (h._id === id ? { ...h, ...updates } : h)));
      }),
    [updateHabitRaw],
  );

  const deleteHabitMut = useMemo(
    () =>
      deleteHabitRaw.withOptimisticUpdate((store: any, { id }: any) => {
        const habitsNow = store.getQuery(api.habits.get, {});
        if (habitsNow !== undefined) store.setQuery(api.habits.get, {}, habitsNow.filter((h: any) => h._id !== id));
        removeCloudLogs(store, id);
      }),
    [deleteHabitRaw],
  );

  const toggleLog = useMemo(
    () =>
      toggleLogRaw.withOptimisticUpdate((store: any, { habitId, date, target }: any) => {
        toggleCloudLog(store, habitId, date, target);
      }),
    [toggleLogRaw],
  );

  useEffect(() => {
    return () => {
      for (const key in pendingTimersRef.current) {
        clearTimeout(pendingTimersRef.current[key]);
      }
    };
  }, []);

  useEffect(() => {
    setPendingLogValues((prev) => {
      let changed = false;
      const next = { ...prev };

      for (const key in prev) {
        const pendingValue = prev[key];
        const [habitId, date] = key.split("|");
        const serverValue = serverLogs[habitId]?.[date] ?? 0;
        const normalizedPending = pendingValue <= 0 ? 0 : pendingValue;
        if (serverValue === normalizedPending) {
          delete next[key];
          changed = true;
        }
      }

      return changed ? next : prev;
    });
  }, [serverLogs]);

  const addHabit = (name: string, color: string, icon: string, target: number = 1, streakGoal?: number) => {
    createHabit({ name, color, icon, target, streakGoal });
  };

  const updateHabit = (id: string, updates: Partial<Habit>) => {
    if (isOptimisticId(id)) return;
    updateHabitMut({ id, ...updates });
  };

  const deleteHabit = (id: string) => {
    if (isOptimisticId(id)) return;
    deleteHabitMut({ id });
  };

  const toggleHabitDate = (habitId: string, date: Date, target: number = 1) => {
    if (isOptimisticId(habitId)) return;
    const dateString = format(date, 'yyyy-MM-dd');
    const key = logKey(habitId, dateString);
    const existingTimer = pendingTimersRef.current[key];
    if (existingTimer) {
      clearTimeout(existingTimer);
      delete pendingTimersRef.current[key];
    }
    setPendingLogValues((prev) => {
      if (!(key in prev)) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
    toggleLog({ habitId, date: dateString, target });
  };

  const updateHabitDate = (habitId: string, date: Date, value: number) => {
    if (isOptimisticId(habitId)) return;
    const dateString = format(date, 'yyyy-MM-dd');
    const key = logKey(habitId, dateString);
    const normalizedValue = Number.isFinite(value) ? value : 0;

    setPendingLogValues((prev) => ({ ...prev, [key]: normalizedValue }));

    const existingTimer = pendingTimersRef.current[key];
    if (existingTimer) {
      clearTimeout(existingTimer);
    }

    pendingTimersRef.current[key] = setTimeout(() => {
      delete pendingTimersRef.current[key];
      void updateLog({ habitId, date: dateString, value: normalizedValue }).finally(() => {
        // A newer amount waiting to be sent is not this one, even if it's the same number.
        if (!pendingTimersRef.current[key]) forgetUnsentAmount(habitId, dateString, normalizedValue);
      });
    }, LOG_UPDATE_DEBOUNCE_MS);
  };

  return { habits, logs, loaded, addHabit, deleteHabit, updateHabit, toggleHabitDate, updateHabitDate };
}
