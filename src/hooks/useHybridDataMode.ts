import { useState } from 'react';

export type HybridDataMode = 'local' | 'cloud';

export function hasStoredConvexSession(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const key = window.localStorage.key(i);
      if (key?.startsWith('__convexAuthRefreshToken_') && window.localStorage.getItem(key)) return true;
    }
  } catch {
    // Storage unavailable means there is no usable cached session.
  }
  return false;
}

export function selectHybridDataMode(hadStoredSession: boolean, isAuthenticated: boolean, isLoading: boolean): HybridDataMode {
  const sessionDead = !isLoading && !isAuthenticated;
  return (hadStoredSession || isAuthenticated) && !sessionDead ? 'cloud' : 'local';
}

export function useHybridDataMode(isAuthenticated: boolean, isLoading: boolean): HybridDataMode {
  const [hadStoredSession] = useState(hasStoredConvexSession);
  return selectHybridDataMode(hadStoredSession, isAuthenticated, isLoading);
}
