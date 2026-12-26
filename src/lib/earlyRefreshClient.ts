import { ConvexReactClient } from 'convex/react';

// Compares against the device clock, so this is only a hint: the server still decides what is valid.
function looksExpired(jwt: string): boolean {
  try {
    const payload = jwt.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(atob(payload)).exp * 1000 <= Date.now();
  } catch {
    return false;
  }
}

/**
 * On launch Convex Auth offers the stored token first, even when it expired while the app was
 * closed. The server rejects it, and only then does the client refresh and connect all over again.
 * This refreshes an expired token as soon as the socket opens and signs in on that same socket.
 *
 * It waits for the socket because a refresh sent into a dead network can hang while holding Convex
 * Auth's cross-tab lock, which would block every later refresh. If the socket or the refresh fails,
 * the stored token is offered as before, so the usual reject, refresh and reconnect still recovers.
 */
export class EarlyRefreshClient extends ConvexReactClient {
  setAuth(...[fetchToken, onChange]: Parameters<ConvexReactClient['setAuth']>) {
    super.setAuth(async (args) => {
      const token = await fetchToken(args);
      if (args.forceRefreshToken || !token || !looksExpired(token)) return token;
      if (!(await this.firstConnectSucceeds())) return token;
      return fetchToken({ forceRefreshToken: true }).catch(() => token);
    }, onChange);
  }

  private firstConnectSucceeds(): Promise<boolean> {
    return new Promise((resolve) => {
      const check = () => {
        const { isWebSocketConnected, connectionRetries } = this.connectionState();
        if (!isWebSocketConnected && connectionRetries === 0) return;
        unsubscribe();
        resolve(isWebSocketConnected);
      };
      const unsubscribe = this.subscribeToConnectionState(check);
      check();
    });
  }
}
