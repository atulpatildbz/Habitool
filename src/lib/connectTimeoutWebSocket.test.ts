import { afterEach, beforeEach, expect, it, vi } from 'vitest';

class FakeWebSocket extends EventTarget {
  close = vi.fn();
}

let ConnectTimeoutWebSocket: typeof import('./connectTimeoutWebSocket').ConnectTimeoutWebSocket;

beforeEach(async () => {
  vi.useFakeTimers();
  vi.stubGlobal('WebSocket', FakeWebSocket);
  vi.resetModules(); // the class extends the stub, and the backoff is module state
  ({ ConnectTimeoutWebSocket } = await import('./connectTimeoutWebSocket'));
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function timeToGiveUp() {
  const socket = new ConnectTimeoutWebSocket('ws://test');
  const start = Date.now();
  while (!vi.mocked(socket.close).mock.calls.length) vi.advanceTimersByTime(1000);
  return Date.now() - start;
}

it('closes a hung connect, waiting longer each time until one succeeds', () => {
  expect([1, 2, 3, 4].map(timeToGiveUp)).toEqual([10_000, 20_000, 40_000, 40_000]);
  new ConnectTimeoutWebSocket('ws://test').dispatchEvent(new Event('open'));
  expect(timeToGiveUp()).toBe(10_000);
});

it.each(['open', 'close'])('leaves the socket alone after %s', (event) => {
  const socket = new ConnectTimeoutWebSocket('ws://test');
  socket.dispatchEvent(new Event(event));
  vi.advanceTimersByTime(600_000);
  expect(socket.close).not.toHaveBeenCalled();
});
