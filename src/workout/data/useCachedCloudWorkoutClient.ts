import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useConvexAuth, useQuery } from 'convex/react';
// @ts-ignore generated Convex API is available at build time
import { api } from '../../../convex/_generated/api';
import { storage } from '../../lib/storage';
import { localDateFromTimestamp } from '../model/date';
import { type WorkoutCommand, type WorkoutEnvironment, type WorkoutState } from '../model/workoutReducer';
import type { WorkoutClient } from './workoutClient';
import {
  applyBufferedWorkoutCommands,
  getWorkoutCloudCacheKey,
  getWorkoutCloudOwnerPointerKey,
  parseWorkoutCloudCache,
  replayBufferedWorkoutCommands,
  reduceWorkoutForClient,
  serializeWorkoutCloudCache,
  type BufferedWorkoutCommand,
} from './workoutCloud';
import { useConvexWorkoutClient } from './useConvexWorkoutClient';

function createId(): string {
  return globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export function useCachedCloudWorkoutClient(deployment: string): WorkoutClient {
  const { isAuthenticated } = useConvexAuth();
  const viewer = useQuery(api.users.getCurrent, isAuthenticated ? {} : 'skip');
  const cloud = useConvexWorkoutClient();
  const ownerKey = viewer?.id;
  const ownerPointerKey = getWorkoutCloudOwnerPointerKey(deployment);
  const priorOwnerKey = storage.getItem(ownerPointerKey) ?? undefined;
  const effectiveOwnerKey = ownerKey ?? priorOwnerKey;
  const cacheKey = effectiveOwnerKey ? getWorkoutCloudCacheKey(deployment, effectiveOwnerKey) : undefined;
  const [cached, setCached] = useState<WorkoutState | undefined>(() => effectiveOwnerKey && cacheKey
    ? parseWorkoutCloudCache(storage.getItem(cacheKey), deployment, effectiveOwnerKey)
    : undefined);
  const [buffered, setBuffered] = useState<BufferedWorkoutCommand[]>([]);
  const [replayError, setReplayError] = useState<string>();
  const lastOwnerKeyRef = useRef<string>();
  const replayingRef = useRef(false);
  const bufferedRef = useRef(buffered);
  bufferedRef.current = buffered;
  const cachedBase = cached ?? cloud.serverState;
  const projected = useMemo(() => applyBufferedWorkoutCommands(cachedBase, buffered), [cachedBase, buffered]);
  const useLive = isAuthenticated && cloud.loaded && buffered.length === 0;
  const state = useLive ? cloud.state : projected;

  useEffect(() => {
    if (!ownerKey || !cacheKey || ownerKey === lastOwnerKeyRef.current) return;
    lastOwnerKeyRef.current = ownerKey;
    storage.setItem(ownerPointerKey, ownerKey);
    setCached(parseWorkoutCloudCache(storage.getItem(cacheKey), deployment, ownerKey));
  }, [cacheKey, deployment, ownerKey, ownerPointerKey]);

  useEffect(() => {
    if (!useLive || !ownerKey || !cacheKey) return;
    storage.setItem(cacheKey, serializeWorkoutCloudCache(deployment, cloud.serverState, ownerKey));
  }, [cacheKey, deployment, cloud.serverState, ownerKey, useLive]);

  useEffect(() => {
    if (!isAuthenticated || replayingRef.current || bufferedRef.current.length === 0) return;
    replayingRef.current = true;
    const pending = bufferedRef.current;
    void replayBufferedWorkoutCommands(cachedBase, pending, cloud.mutations)
      .then((replayedState) => {
        if (ownerKey && cacheKey) storage.setItem(cacheKey, serializeWorkoutCloudCache(deployment, replayedState, ownerKey));
        setCached(replayedState);
        setBuffered((current) => current.slice(pending.length));
        setReplayError(undefined);
      })
      .catch((cause) => setReplayError(cause instanceof Error ? cause.message : String(cause)))
      .finally(() => { replayingRef.current = false; });
  }, [buffered, cacheKey, cachedBase, cloud.mutations, deployment, isAuthenticated, ownerKey]);

  const dispatch = useCallback((command: WorkoutCommand, override?: Partial<WorkoutEnvironment>) => {
    if (isAuthenticated) {
      cloud.dispatch(command, override);
      return;
    }
    const now = override?.now ?? Date.now();
    const env: WorkoutEnvironment = {
      now,
      localDate: override?.localDate ?? localDateFromTimestamp(now),
      createId: override?.createId ?? createId,
    };
    // Validate synchronously against the latest projection before recording intent.
    reduceWorkoutForClient(applyBufferedWorkoutCommands(cachedBase, bufferedRef.current), command, env);
    setBuffered((current) => [...current, { command, env, writeId: createId() }]);
  }, [cachedBase, cloud, isAuthenticated]);

  return {
    state,
    readiness: replayError ? 'error' : useLive || cached ? 'ready' : 'loading',
    syncStatus: replayError ? 'error' : useLive ? cloud.syncStatus : 'syncing',
    error: replayError ?? cloud.error,
    priorPerformance: cloud.priorPerformance,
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
  };
}
