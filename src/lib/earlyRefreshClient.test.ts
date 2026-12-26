// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { EarlyRefreshClient } from './earlyRefreshClient';

const jwt = (secondsFromNow: number) => `h.${btoa(JSON.stringify({ exp: Date.now() / 1000 + secondsFromNow }))}.s`;
const EXPIRED = jwt(-60);
const FRESH = jwt(3600);

class FakeSocket {
  onopen = () => {};
  onclose = (_: { code: number; reason: string }) => {};
  sent: any[] = [];
  constructor() {
    socket = this;
  }
  send(message: string) {
    this.sent.push(JSON.parse(message));
  }
  close() {}
}
let socket: FakeSocket;
let client: EarlyRefreshClient;

const flush = () => vi.advanceTimersByTimeAsync(0);
const offeredTokens = () => socket.sent.filter((m) => m.type === 'Authenticate').map((m) => m.value);

// Mimics Convex Auth: the stored token, or on a forced call the result of a refresh.
async function launch(stored: string | null, refresh: () => Promise<string | null> = async () => FRESH) {
  const fetchToken = vi.fn(({ forceRefreshToken }) => (forceRefreshToken ? refresh() : Promise.resolve(stored)));
  client.setAuth(fetchToken);
  await flush();
  return { refreshes: () => fetchToken.mock.calls.filter(([args]) => args.forceRefreshToken).length };
}

beforeEach(() => {
  vi.useFakeTimers();
  client = new EarlyRefreshClient('https://test-animal-123.convex.cloud', {
    webSocketConstructor: FakeSocket as unknown as typeof WebSocket,
    logger: false,
  });
});
afterEach(() => {
  void client.close();
  vi.useRealTimers();
});

it('refreshes an expired token once the socket opens, and never offers the expired one', async () => {
  const { refreshes } = await launch(EXPIRED);
  expect(refreshes()).toBe(0);
  socket.onopen();
  await flush();
  expect(refreshes()).toBe(1);
  expect(offeredTokens()).toEqual([FRESH]);
});

it.each([['a valid token', FRESH], ['a token it cannot read', 'not-a-jwt']])('offers %s straight away', async (_, token) => {
  const { refreshes } = await launch(token);
  socket.onopen();
  await flush();
  expect(refreshes()).toBe(0);
  expect(offeredTokens()).toEqual([token]);
});

it('offers the stored token if the refresh fails, so the server-driven refresh can still run', async () => {
  await launch(EXPIRED, () => Promise.reject(new TypeError('Failed to fetch')));
  socket.onopen();
  await flush();
  expect(offeredTokens()).toEqual([EXPIRED]);
});

it('does not refresh when the first connect fails', async () => {
  const { refreshes } = await launch(EXPIRED);
  const first = socket;
  first.onclose({ code: 1006, reason: '' });
  await vi.advanceTimersByTimeAsync(2000);
  expect(socket).not.toBe(first);
  socket.onopen();
  await flush();
  expect(refreshes()).toBe(0);
  expect(offeredTokens()).toEqual([EXPIRED]);
});

it('signs in with nothing when the session was revoked', async () => {
  await launch(EXPIRED, async () => null);
  socket.onopen();
  await flush();
  expect(offeredTokens()).toEqual([]);
});
