import { afterEach, describe, expect, it, vi } from 'vitest';
import { FunctionsClient } from '@supabase/functions-js';
import { sendProblemReport } from './problemReport.js';
import { getSupabaseClient } from './supabaseClient.js';

vi.mock('./supabaseClient.js', () => ({ getSupabaseClient: vi.fn() }));

function authenticatedClient(functions) {
  return {
    auth: { getSession: vi.fn().mockResolvedValue({ data: { session: { user: { id: 'user-1' } } }, error: null }) },
    functions,
  };
}

describe('problem report delivery', () => {
  afterEach(() => vi.useRealTimers());

  it('ends a stalled relay request instead of leaving the modal stuck sending', async () => {
    vi.useFakeTimers();
    const functions = new FunctionsClient('https://relay.test', {
      customFetch: (_url, { signal }) =>
        new Promise((_resolve, reject) => {
          signal.addEventListener('abort', () => reject(new Error('Request aborted')), { once: true });
        }),
    });
    getSupabaseClient.mockResolvedValue(authenticatedClient(functions));
    const failed = expect(sendProblemReport({ text: 'Frozen', details: '' })).rejects.toThrow();
    await vi.advanceTimersByTimeAsync(15000);
    await failed;
  });

  it('does not claim delivery when the response is missing confirmation', async () => {
    getSupabaseClient.mockResolvedValue(
      authenticatedClient({ invoke: vi.fn().mockResolvedValue({ data: { ok: true }, error: null }) }),
    );
    await expect(sendProblemReport({ text: 'Frozen', details: '' })).rejects.toThrow('Could not confirm delivery');
  });
});
