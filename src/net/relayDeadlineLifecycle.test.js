import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RelayDeadlineLifecycle } from './relayDeadlineLifecycle.js';

function setup(state) {
  const client = { state, _dispatch: vi.fn(), _resolveClaim: vi.fn(), onEvent: vi.fn(), destroy: vi.fn() };
  const clearSavedSession = vi.fn();
  const lifecycle = new RelayDeadlineLifecycle(client, { maxTimerDelayMs: 1000, clearSavedSession });
  return { client, lifecycle, clearSavedSession };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('game deadlines', () => {
  it('settles a board recovery and a server-managed claim when they expire', () => {
    const { client, lifecycle } = setup({
      pendingBoardRecovery: { expiresAt: Date.now() + 500 },
      pendingClaim: { claimId: 'c1', serverManaged: true, expiresAt: Date.now() + 800 },
    });
    lifecycle.scheduleBoardRecovery();
    lifecycle.scheduleServerManagedClaim();

    vi.advanceTimersByTime(499);
    expect(client._dispatch).not.toHaveBeenCalled();
    vi.advanceTimersByTime(301);

    expect(client._dispatch).toHaveBeenCalledWith({ t: 'settleClaim' });
    expect(client._resolveClaim).toHaveBeenCalledWith('c1');
  });

  it('waits out a session longer than one timer before expiring it', () => {
    const { client, lifecycle, clearSavedSession } = setup({ sessionExpiresAt: Date.now() + 2500 });
    lifecycle.scheduleSessionExpiry();

    vi.advanceTimersByTime(2499);
    expect(clearSavedSession).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);

    expect(clearSavedSession).toHaveBeenCalledOnce();
    expect(client.onEvent).toHaveBeenCalledWith({ type: 'sessionExpired' });
    expect(client.destroy).toHaveBeenCalledOnce();
  });

  it('expires an already elapsed session immediately', () => {
    const { client, lifecycle } = setup({ sessionExpiresAt: Date.now() - 1 });
    lifecycle.scheduleSessionExpiry();

    expect(client.destroy).toHaveBeenCalledOnce();
  });
});
