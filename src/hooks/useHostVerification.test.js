import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useHostVerification } from './useHostVerification.js';
import { saveHostCaptchaReceipt } from '../utils/hostCaptchaReceipt.js';

const invoke = vi.hoisted(() => vi.fn());
vi.mock('../net/supabaseClient.js', () => ({
  getSupabaseClient: async () => ({
    auth: { getSession: async () => ({ data: { session: { user: { id: 'guest' } } }, error: null }) },
    functions: { invoke },
  }),
}));
beforeEach(() => {
  saveHostCaptchaReceipt(null);
  invoke.mockReset();
});

describe('host verification flow', () => {
  it('rejects a response claiming verification without a usable receipt', async () => {
    invoke.mockResolvedValue({ data: { required: false, receipt: '' }, error: null });
    const { result } = renderHook(useHostVerification);
    await expect(result.current.verifyHost()).rejects.toThrow('Could not read host verification status');
    expect(result.current.challenge).toBeNull();
  });

  it('does not open a late challenge after cancellation during the status request', async () => {
    let respond;
    invoke.mockReturnValue(
      new Promise((resolve) => {
        respond = resolve;
      }),
    );
    const { result } = renderHook(useHostVerification);
    let done;
    act(() => {
      done = result.current.verifyHost();
    });
    const cancelled = expect(done).rejects.toThrow('Host verification cancelled');
    await waitFor(() => expect(invoke).toHaveBeenCalledOnce());
    act(() => result.current.cancel());
    await act(async () => {
      respond({ data: { required: true }, error: null });
      await cancelled;
    });
    expect(result.current.challenge).toBeNull();
  });

  it('shows a challenge only when required and caches the verified receipt for later requests', async () => {
    invoke
      .mockResolvedValueOnce({ data: { required: true }, error: null })
      .mockResolvedValueOnce({ data: { required: false, receipt: 'signed-receipt' }, error: null })
      .mockResolvedValueOnce({ data: { required: false, receipt: 'signed-receipt' }, error: null });
    const { result } = renderHook(useHostVerification);
    let done;
    act(() => {
      done = result.current.verifyHost('host@example.com');
    });
    await waitFor(() => expect(result.current.challenge).toBeTruthy());
    await act(async () => {
      await result.current.submit('captcha-token');
      await done;
    });
    expect(result.current.challenge).toBeNull();
    await act(async () => result.current.verifyHost());
    expect(invoke).toHaveBeenLastCalledWith('game-relay', {
      body: { operation: 'verify-host', receipt: 'signed-receipt' },
      timeout: 15000,
    });
  });

  it('keeps a failed challenge retryable and rejects cancellation without claiming verification', async () => {
    invoke
      .mockResolvedValueOnce({ data: { required: true }, error: null })
      .mockResolvedValueOnce({ data: { error: 'Verification failed' }, error: null });
    const { result } = renderHook(useHostVerification);
    let done;
    act(() => {
      done = result.current.verifyHost();
    });
    const cancelled = expect(done).rejects.toThrow('Host verification cancelled');
    await waitFor(() => expect(result.current.challenge).toBeTruthy());
    await expect(result.current.submit('bad-token')).rejects.toThrow('Verification failed');
    expect(result.current.challenge).toBeTruthy();
    act(() => result.current.cancel());
    await cancelled;
    expect(result.current.challenge).toBeNull();
  });
});
