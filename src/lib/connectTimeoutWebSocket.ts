const CONNECT_TIMEOUT_MS = 10_000;
const MAX_CONNECT_TIMEOUT_MS = 40_000;

// Doubles while connects keep timing out, so a link that is slow rather than dead still gets through.
let connectTimeout = CONNECT_TIMEOUT_MS;

/**
 * A WebSocket that gives up if it hasn't opened in time. Chrome opens one WebSocket per host at a
 * time, and Convex abandons a hung connect without closing it, so every retry queues behind it for
 * minutes. Closing it here makes Convex see an ordinary failed connect and retry with its own backoff.
 */
export class ConnectTimeoutWebSocket extends WebSocket {
  constructor(url: string | URL, protocols?: string | string[]) {
    super(url, protocols);
    const timer = setTimeout(() => {
      connectTimeout = Math.min(connectTimeout * 2, MAX_CONNECT_TIMEOUT_MS);
      this.close();
    }, connectTimeout);
    this.addEventListener('open', () => {
      clearTimeout(timer);
      connectTimeout = CONNECT_TIMEOUT_MS;
    });
    this.addEventListener('close', () => clearTimeout(timer));
  }
}
