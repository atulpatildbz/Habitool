import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useConvexAuth, useMutation, useQueries, useQuery } from 'convex/react';
// @ts-ignore generated Convex API is available at build time
import { api } from '../../../convex/_generated/api';
import { localDateFromTimestamp } from '../model/date';
import { createWorkoutState, type WorkoutCommand, type WorkoutEnvironment, type WorkoutState } from '../model/workoutReducer';
import type { WorkoutClient } from './workoutClient';
import {
  adaptPriorPerformance,
  adaptWorkoutSnapshot,
  executeWorkoutMutationPlan,
  planWorkoutCommand,
  reduceWorkoutForClient,
  type WorkoutBackendMutations,
  type WorkoutDayBundlePayload,
} from './workoutCloud';

const HISTORY_PAST_DAYS = 120;
const HISTORY_FUTURE_DAYS = 7;

function createId(): string {
  return globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function dateOffset(days: number): string {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return localDateFromTimestamp(date.getTime());
}

export type ConvexWorkoutClientResult = WorkoutClient & {
  loaded: boolean;
  serverState: WorkoutState;
  mutations: WorkoutBackendMutations;
};

export function useConvexWorkoutClient(): ConvexWorkoutClientResult {
  const { isAuthenticated } = useConvexAuth();
  const bootstrap = useQuery(api.workouts.bootstrap, isAuthenticated ? {} : 'skip');
  const historyRows = useQuery(api.workouts.historyRange, isAuthenticated ? { from: dateOffset(-HISTORY_PAST_DAYS), to: dateOffset(HISTORY_FUTURE_DAYS) } : 'skip');
  const dayQueries = useMemo(() => isAuthenticated ? Object.fromEntries((historyRows ?? []).map((row: any) => [
    row.clientId,
    { query: api.workoutEntries.dayDetail, args: { dayClientId: row.clientId } },
  ])) : {}, [historyRows, isAuthenticated]);
  const detailResults = useQueries(dayQueries) as Record<string, WorkoutDayBundlePayload | undefined | Error>;

  const upsertSettings = useMutation(api.workouts.upsertSettings);
  const upsertSequence = useMutation(api.workouts.upsertSequence);
  const upsertDay = useMutation(api.workouts.upsertDay);
  const upsertPersonalExercise = useMutation(api.workoutEntries.upsertPersonalExercise);
  const upsertItem = useMutation(api.workoutEntries.upsertItem);
  const upsertSet = useMutation(api.workoutEntries.upsertSet);
  const finishDay = useMutation(api.workouts.finishDay);
  const skipDay = useMutation(api.workouts.skipDay);
  const deleteDay = useMutation(api.workouts.deleteDay);
  const mutations = useMemo<WorkoutBackendMutations>(() => ({
    upsertSettings,
    upsertSequence,
    upsertDay,
    upsertPersonalExercise,
    upsertItem,
    upsertSet,
    finishDay,
    skipDay,
    deleteDay,
  }), [upsertSettings, upsertSequence, upsertDay, upsertPersonalExercise, upsertItem, upsertSet, finishDay, skipDay, deleteDay]);

  const details = useMemo(() => Object.values(detailResults).filter((value): value is WorkoutDayBundlePayload => Boolean(value && !(value instanceof Error))), [detailResults]);
  const loaded = bootstrap !== undefined && historyRows !== undefined;
  const liveState = useMemo(() => bootstrap ? adaptWorkoutSnapshot(bootstrap, details) : createWorkoutState(), [bootstrap, details]);
  const priorPerformance = useMemo(() => adaptPriorPerformance(bootstrap?.priorPerformance), [bootstrap]);
  const [optimisticState, setOptimisticState] = useState<WorkoutState>();
  const [syncStatus, setSyncStatus] = useState<WorkoutClient['syncStatus']>('syncing');
  const [error, setError] = useState<string>();
  const pendingWritesRef = useRef(0);
  const mutationQueueRef = useRef<Promise<void>>(Promise.resolve());
  const stateRef = useRef(liveState);
  stateRef.current = optimisticState ?? liveState;

  useEffect(() => {
    if (!loaded || pendingWritesRef.current > 0) return;
    setOptimisticState(undefined);
    setSyncStatus('synced');
    setError(undefined);
  }, [loaded, liveState]);

  const dispatch = useCallback((command: WorkoutCommand, override?: Partial<WorkoutEnvironment>) => {
    const now = override?.now ?? Date.now();
    const env: WorkoutEnvironment = {
      now,
      localDate: override?.localDate ?? localDateFromTimestamp(now),
      createId: override?.createId ?? createId,
    };
    const before = stateRef.current;
    const after = reduceWorkoutForClient(before, command, env);
    stateRef.current = after;
    setOptimisticState(after);
    setSyncStatus('syncing');
    setError(undefined);
    const plan = planWorkoutCommand(before, after, command, env, createId());
    pendingWritesRef.current += 1;
    const execute = () => executeWorkoutMutationPlan(plan, mutations);
    const queued = mutationQueueRef.current.then(execute, execute);
    mutationQueueRef.current = queued.then(() => undefined, () => undefined);
    void queued
      .then(() => {
        pendingWritesRef.current -= 1;
        if (pendingWritesRef.current === 0) setSyncStatus('synced');
      })
      .catch((cause) => {
        pendingWritesRef.current -= 1;
        setError(cause instanceof Error ? cause.message : String(cause));
        setSyncStatus('error');
      });
  }, [mutations]);

  const state = optimisticState ?? liveState;
  return {
    state,
    readiness: error ? 'error' : loaded ? 'ready' : 'loading',
    syncStatus,
    error,
    priorPerformance,
    dispatch,
    history: (from, to) => (Object.values(state.daysById) as WorkoutState['daysById'][string][])
      .filter((day) => (!from || day.localDate >= from) && (!to || day.localDate <= to))
      .sort((a, b) => b.localDate.localeCompare(a.localDate)),
    dayDetail: (dayId) => {
      const items = (Object.values(state.itemsById) as WorkoutState['itemsById'][string][])
        .filter((item) => item.dayId === dayId).sort((a, b) => a.createdAt - b.createdAt);
      const itemIds = new Set(items.map((item) => item.id));
      return {
        day: state.daysById[dayId],
        items,
        sets: (Object.values(state.setsById) as WorkoutState['setsById'][string][])
          .filter((set) => itemIds.has(set.itemId)).sort((a, b) => a.order - b.order),
      };
    },
    loaded,
    serverState: liveState,
    mutations,
  };
}
