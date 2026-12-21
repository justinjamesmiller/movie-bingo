import { describe, expect, it, vi } from 'vitest';
import { RelayApi } from './relayApi.js';

describe('RelayApi', () => {
  it('updates Realtime authentication from the current refreshed session before joining channels', async () => {
    const setAuth = vi.fn();
    const supabase = {
      auth: {
        getSession: vi.fn().mockResolvedValue({
          data: { session: { access_token: 'refreshed-token', user: { id: 'user-1' } } },
          error: null,
        }),
      },
      realtime: { setAuth },
    };
    const api = new RelayApi(() => supabase, vi.fn());

    await expect(api.ensureAuthenticated()).resolves.toBe('user-1');

    expect(setAuth).toHaveBeenCalledWith('refreshed-token');
  });
});
