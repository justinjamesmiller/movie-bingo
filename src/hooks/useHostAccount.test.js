import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useHostAccount } from './useHostAccount.js';
import { useHostVerification } from './useHostVerification.js';
import { RelayApi } from '../net/relayApi.js';
import { getHostCaptchaReceipt, saveHostCaptchaReceipt } from '../utils/hostCaptchaReceipt.js';

const getClient = vi.hoisted(() => vi.fn());
vi.mock('../net/supabaseClient.js', () => ({ getSupabaseClient: getClient }));
const user = { id: 'host-id', is_anonymous: false, email: 'host@example.com', email_confirmed_at: '2026-12-23' };
let client;
let authChanged;
let unsubscribe;

beforeEach(() => {
  saveHostCaptchaReceipt(null);
  unsubscribe = vi.fn();
  client = {
    auth: {
      getSession: vi.fn().mockResolvedValue({ data: { session: { user } }, error: null }),
      onAuthStateChange: vi.fn((callback) => {
        authChanged = callback;
        return { data: { subscription: { unsubscribe } } };
      }),
      signInWithOtp: vi.fn().mockResolvedValue({ error: null }),
      verifyOtp: vi.fn().mockResolvedValue({ data: { session: { user } }, error: null }),
      signOut: vi.fn().mockResolvedValue({ error: null }),
    },
    functions: { invoke: vi.fn().mockResolvedValue({ data: { games: [], nextCursor: null }, error: null }) },
  };
  getClient.mockReset().mockResolvedValue(client);
});

describe('host account authentication', () => {
  it('waits for CAPTCHA before sending email and reuses verification after sign-in for game creation', async () => {
    client.auth.getSession.mockResolvedValue({
      data: { session: { user: { id: 'guest', is_anonymous: true } } },
      error: null,
    });
    client.functions.invoke
      .mockResolvedValueOnce({ data: { required: true }, error: null })
      .mockResolvedValueOnce({ data: { required: false, receipt: 'email-receipt' }, error: null })
      .mockResolvedValueOnce({ data: { required: false, receipt: 'account-receipt' }, error: null })
      .mockResolvedValueOnce({ data: { code: 'ABCD' }, error: null });
    const { result } = renderHook(() => {
      const verification = useHostVerification();
      return { verification, account: useHostAccount(verification.verifyHost) };
    });
    await waitFor(() => expect(result.current.account.loading).toBe(false));
    let emailRequest;
    act(() => {
      emailRequest = result.current.account.requestLink(user.email);
    });
    await waitFor(() => expect(result.current.verification.challenge).toBeTruthy());
    expect(client.auth.signInWithOtp).not.toHaveBeenCalled();
    expect(client.functions.invoke).toHaveBeenLastCalledWith('game-relay', {
      body: { operation: 'verify-host', email: user.email },
      timeout: 15000,
    });
    await act(async () => {
      await result.current.verification.submit('captcha-token');
      await emailRequest;
    });
    expect(client.auth.signInWithOtp).toHaveBeenCalledOnce();
    expect(getHostCaptchaReceipt()).toBe('email-receipt');
    expect(result.current.verification.challenge).toBeNull();
    client.auth.getSession.mockResolvedValue({ data: { session: { user } }, error: null });
    act(() => authChanged('SIGNED_IN', { user }));
    await act(async () => result.current.verification.verifyHost());
    expect(result.current.verification.challenge).toBeNull();
    expect(client.functions.invoke).toHaveBeenLastCalledWith('game-relay', {
      body: { operation: 'verify-host', receipt: 'email-receipt' },
      timeout: 15000,
    });
    await new RelayApi(() => client).request('create', { name: 'Host' });
    expect(client.functions.invoke).toHaveBeenLastCalledWith('game-relay', {
      body: { operation: 'create', hostCaptchaReceipt: 'account-receipt', name: 'Host' },
    });
    expect(client.functions.invoke).toHaveBeenCalledTimes(4);
  });

  it('verifies an email code in the current app session without repeating CAPTCHA or losing its receipt', async () => {
    client.auth.getSession.mockResolvedValue({
      data: { session: { user: { id: 'guest', is_anonymous: true } } },
      error: null,
    });
    client.auth.verifyOtp.mockImplementation(async () => {
      authChanged('SIGNED_IN', { user });
      return { data: { session: { user } }, error: null };
    });
    const verifyHost = vi.fn();
    const { result } = renderHook(() => useHostAccount(verifyHost));
    await waitFor(() => expect(result.current.loading).toBe(false));
    saveHostCaptchaReceipt('existing-receipt');
    await act(async () => result.current.verifyCode(' host@example.com ', ' 123456 '));
    expect(client.auth.verifyOtp).toHaveBeenCalledWith({ email: 'host@example.com', token: '123456', type: 'email' });
    expect(result.current.user).toEqual(user);
    expect(verifyHost).not.toHaveBeenCalled();
    expect(client.auth.signInWithOtp).not.toHaveBeenCalled();
    expect(getHostCaptchaReceipt()).toBe('existing-receipt');
  });

  it('rejects invalid code input and surfaces expired codes without signing in', async () => {
    client.auth.getSession.mockResolvedValue({ data: { session: null }, error: null });
    const { result } = renderHook(useHostAccount);
    await waitFor(() => expect(result.current.loading).toBe(false));
    await expect(result.current.verifyCode('', '123456')).rejects.toThrow('Enter your email address');
    for (const code of ['', '12345', 'abcdef', '12345678901']) {
      await expect(result.current.verifyCode(user.email, code)).rejects.toThrow('code from your email');
    }
    expect(client.auth.verifyOtp).not.toHaveBeenCalled();
    client.auth.verifyOtp.mockResolvedValue({ data: { session: null }, error: new Error('Code has expired') });
    await expect(result.current.verifyCode(user.email, '12345678')).rejects.toThrow('Code has expired');
    expect(client.auth.verifyOtp).toHaveBeenCalledWith({ email: user.email, token: '12345678', type: 'email' });
    expect(result.current.user).toBeNull();
  });

  it('requires a confirmed account session after verifying a code', async () => {
    const { result } = renderHook(useHostAccount);
    await waitFor(() => expect(result.current.loading).toBe(false));
    for (const session of [
      null,
      { user: { ...user, email_confirmed_at: null } },
      { user: { id: 'guest', is_anonymous: true } },
    ]) {
      client.auth.verifyOtp.mockResolvedValue({ data: { session }, error: null });
      await expect(result.current.verifyCode(user.email, '123456')).rejects.toThrow('Could not confirm your sign-in');
    }
  });

  it('requires host verification before sending a magic link and sends nothing when verification fails', async () => {
    const verifyHost = vi.fn().mockResolvedValue(undefined);
    const { result } = renderHook(() => useHostAccount(verifyHost));
    await waitFor(() => expect(result.current.loading).toBe(false));
    await result.current.requestLink(' host@example.com ');
    expect(verifyHost).toHaveBeenCalledWith('host@example.com');
    expect(client.auth.signInWithOtp).toHaveBeenCalledOnce();
    verifyHost.mockRejectedValue(new Error('Host verification cancelled.'));
    await expect(result.current.requestLink('host@example.com')).rejects.toThrow('Host verification cancelled');
    expect(client.auth.signInWithOtp).toHaveBeenCalledOnce();
  });

  it('recognizes verified accounts, preserves anonymous player identity, and cleans up auth subscriptions', async () => {
    const { result, unmount } = renderHook(useHostAccount);
    await waitFor(() => expect(result.current.user).toEqual(user));
    act(() => authChanged('SIGNED_IN', { user: { id: 'player', is_anonymous: true } }));
    expect(result.current.user).toBeNull();
    expect(result.current.identity.id).toBe('player');
    act(() => authChanged('SIGNED_IN', { user: { ...user, email_confirmed_at: null } }));
    expect(result.current.user).toBeNull();
    unmount();
    expect(unsubscribe).toHaveBeenCalledOnce();
  });

  it('sends a trimmed sign-up/sign-in email with a same-origin app redirect, and signs out locally', async () => {
    const { result } = renderHook(useHostAccount);
    await waitFor(() => expect(result.current.loading).toBe(false));
    await result.current.requestLink('  host@example.com  ');
    expect(client.auth.signInWithOtp).toHaveBeenCalledWith({
      email: 'host@example.com',
      options: { emailRedirectTo: window.location.origin + window.location.pathname },
    });
    await result.current.signOut();
    expect(client.auth.signOut).toHaveBeenCalledWith({ scope: 'local' });
    await expect(result.current.requestLink(' ')).rejects.toThrow('Enter your email');
    client.auth.signInWithOtp.mockResolvedValue({ error: new Error('Email delivery unavailable') });
    await expect(result.current.requestLink(user.email)).rejects.toThrow('Email delivery unavailable');
    client.auth.signOut.mockResolvedValue({ error: new Error('Could not sign out') });
    await expect(result.current.signOut()).rejects.toThrow('Could not sign out');
  });

  it('does not let an outdated initial session overwrite a newer sign-in event', async () => {
    let resolve;
    client.auth.getSession.mockReturnValue(
      new Promise((done) => {
        resolve = done;
      }),
    );
    const { result } = renderHook(useHostAccount);
    await waitFor(() => expect(client.auth.onAuthStateChange).toHaveBeenCalled());
    act(() => authChanged('SIGNED_IN', { user }));
    await act(async () => resolve({ data: { session: null }, error: null }));
    expect(result.current.user).toEqual(user);
  });

  it('surfaces initialization and session-check failures without creating anonymous sessions', async () => {
    getClient.mockRejectedValue(new Error('Missing configuration'));
    const first = renderHook(useHostAccount);
    await waitFor(() => expect(first.result.current.error).toBe('Missing configuration'));
    expect(first.result.current.loading).toBe(false);
    first.unmount();
    getClient.mockResolvedValue(client);
    client.auth.getSession.mockResolvedValue({ data: null, error: new Error('Session unavailable') });
    const second = renderHook(useHostAccount);
    await waitFor(() => expect(second.result.current.error).toBe('Session unavailable'));
    expect(second.result.current.user).toBeNull();
  });

  it('loads account games with pagination and rejects malformed responses', async () => {
    const { result } = renderHook(useHostAccount);
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(await result.current.listGames('ABCD')).toEqual({ games: [], nextCursor: null });
    expect(client.functions.invoke).toHaveBeenCalledWith('game-relay', {
      body: { operation: 'list-host-games', cursor: 'ABCD' },
    });
    client.functions.invoke.mockResolvedValue({ data: { games: null }, error: null });
    await expect(result.current.listGames()).rejects.toThrow('hosted-game list');
  });
});
