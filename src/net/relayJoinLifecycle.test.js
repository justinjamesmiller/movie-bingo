import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RelayJoinLifecycle } from './relayJoinLifecycle.js';

const JOIN_TIMEOUT_MS = 10000;

function setup({ status = 'pending', saved = { code: 'ABCD', myId: 'p1', name: 'Ashley' } } = {}) {
  const client = {
    code: 'ABCD',
    myId: 'p1',
    _pendingJoin: null,
    _destroyed: false,
    _ensureAuthenticated: vi.fn().mockResolvedValue(),
    _relayRequest: vi.fn(async (operation) => (operation === 'join-status' ? { status } : { playerId: 'p1' })),
    _connectChannel: vi.fn().mockResolvedValue(),
    _saveSession: vi.fn(),
    _send: vi.fn(),
    _emitState: vi.fn(),
    onEvent: vi.fn(),
    destroy: vi.fn(() => {
      client._destroyed = true;
    }),
  };
  const clearSavedSession = vi.fn();
  const lifecycle = new RelayJoinLifecycle(client, {
    joinTimeoutMs: JOIN_TIMEOUT_MS,
    recoveryRequestTimeoutMs: 1000,
    getSavedSession: () => saved,
    clearSavedSession,
    isValidReplicatedState: (state) => !!state,
  });
  return { client, lifecycle, clearSavedSession };
}

/** Runs the timers while the promise settles, returning its outcome either way. */
async function settle(promise, ms = JOIN_TIMEOUT_MS + 1000) {
  const outcome = promise.then(
    (value) => ({ value }),
    (error) => ({ error: error.message }),
  );
  await vi.advanceTimersByTimeAsync(ms);
  return outcome;
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('join and rejoin failures', () => {
  it.each([
    ['joining', (lifecycle) => lifecycle.joinGame('abcd', 'Ashley'), 'No response from a host'],
    ['joining as a new player', (lifecycle) => lifecycle.confirmNewJoin('Ashley'), 'No response from the host.'],
    ['claiming a seat', (lifecycle) => lifecycle.claimDisconnectedSeat('p2', 'Ashley'), 'may have ended'],
    ['rejoining', (lifecycle) => lifecycle.rejoinGame(), 'saved seat is preserved'],
  ])('gives up with a clear message when %s gets no answer', async (_name, start, message) => {
    const { client, lifecycle } = setup();

    expect((await settle(start(lifecycle))).error).toContain(message);
    expect(client._pendingJoin).toBeNull();
    expect(client._saveSession).not.toHaveBeenCalled();
  });

  it.each([
    ['claiming a seat', (lifecycle) => lifecycle.claimDisconnectedSeat('p2', 'Ashley')],
    ['rejoining', (lifecycle) => lifecycle.rejoinGame()],
    ['joining as a new player', (lifecycle) => lifecycle.confirmNewJoin('Ashley')],
  ])('saves the session once the host accepts %s', async (_name, start) => {
    const { client, lifecycle } = setup();
    const promise = start(lifecycle);
    await vi.advanceTimersByTimeAsync(0);
    client._pendingJoin.resolve();

    expect((await settle(promise)).error).toBeUndefined();
    expect(client._saveSession).toHaveBeenCalledOnce();
  });

  it.each([
    [404, 'No game was found'],
    [410, 'That game has ended.'],
  ])('forgets the saved session when rejoining returns %i', async (status, message) => {
    const { client, lifecycle, clearSavedSession } = setup();
    client._relayRequest.mockRejectedValue(Object.assign(new Error('gone'), { status }));

    expect((await settle(lifecycle.rejoinGame())).error).toContain(message);
    expect(clearSavedSession).toHaveBeenCalledOnce();
  });

  it('retries a temporary rejoin failure once and keeps the saved session', async () => {
    const { client, lifecycle, clearSavedSession } = setup();
    client._relayRequest.mockRejectedValue(Object.assign(new Error('Server busy.'), { retryable: true }));

    expect((await settle(lifecycle.rejoinGame())).error).toBe('Server busy.');
    expect(client._relayRequest).toHaveBeenCalledTimes(2);
    expect(clearSavedSession).not.toHaveBeenCalled();
  });

  it.each([
    ['revoked', 'The host declined your request to join.'],
    ['pending', 'The host did not respond in time.'],
  ])('ends the wait for host approval when the status stays %s', async (status, reason) => {
    const { client, lifecycle } = setup({ status });
    client._pendingJoin = { awaitingApproval: true };

    await settle(lifecycle.watchJoinApproval('ABCD', 'p1', 'Ashley'));

    expect(client.onEvent).toHaveBeenCalledWith({ type: 'joinDenied', reason });
    expect(client.destroy).toHaveBeenCalledOnce();
  });
});
