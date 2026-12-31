import { describe, expect, it, vi } from 'vitest';
import { RelayApi } from './relayApi.js';
import { saveHostCaptchaReceipt } from '../utils/hostCaptchaReceipt.js';

describe('RelayApi', () => {
  it('attaches the verification receipt only to creation and joining, never gameplay', async () => {
    const invoke = vi.fn().mockResolvedValue({ data: { ok: true }, error: null });
    const api = new RelayApi(() => ({ functions: { invoke } }));
    saveHostCaptchaReceipt('signed-receipt');
    try {
      await api.request('create', { code: 'ABCD' });
      await api.request('join', { code: 'ABCD' });
      await api.request('publish', { code: 'ABCD' });
      for (const call of [0, 1]) {
        expect(invoke.mock.calls[call][1].body.hostCaptchaReceipt).toBe('signed-receipt');
      }
      expect(invoke.mock.calls[2][1].body).toEqual({ operation: 'publish', code: 'ABCD' });
    } finally {
      saveHostCaptchaReceipt(null);
    }
  });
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

  it('surfaces the relay response message instead of the SDK non-2xx summary', async () => {
    const supabase = {
      functions: {
        invoke: vi.fn().mockResolvedValue({
          data: null,
          error: {
            message: 'Edge Function returned a non-2xx status code',
            context: new Response(JSON.stringify({ error: 'Could not create that game code.' }), {
              status: 409,
              headers: { 'Content-Type': 'application/json' },
            }),
          },
        }),
      },
    };
    const api = new RelayApi(() => supabase, vi.fn());

    await expect(api.request('create')).rejects.toMatchObject({
      message: 'Could not create that game code.',
      status: 409,
      retryable: false,
    });
  });
});
