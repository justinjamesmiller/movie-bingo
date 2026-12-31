// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { requireHostCaptcha, requirePlayerCaptcha, verifyHostCaptcha } from './hostCaptcha.js';

const environment = {
  HOST_CAPTCHA_ENABLED: 'true',
  TURNSTILE_SECRET_KEY: 'test-secret',
  HOST_CAPTCHA_SIGNING_SECRET: 'test-signing-secret-with-at-least-32-characters',
  TURNSTILE_ALLOWED_HOSTNAMES: 'justinjamesmiller.github.io, localhost',
};
const guest = { id: 'guest', is_anonymous: true };
const account = { id: 'account', is_anonymous: false, email: 'host@example.com', email_confirmed_at: '2026-12-30' };
const options = { user: guest, sessionId: 'session-1' };

beforeEach(() => {
  vi.stubGlobal('Deno', { env: { get: (name) => environment[name] } });
  vi.spyOn(globalThis, 'fetch').mockResolvedValue({
    ok: true,
    json: async () => ({ success: true, action: 'host', hostname: 'localhost' }),
  });
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('server host CAPTCHA enforcement', () => {
  it('leaves joining open unless player verification is turned on, independently of hosting', async () => {
    await expect(requirePlayerCaptcha(options)).resolves.toBeUndefined();
    expect(await verifyHostCaptcha({ ...options, body: { purpose: 'join' } })).toMatchObject({ required: false });

    vi.stubGlobal('Deno', {
      env: {
        get: (name) => ({ ...environment, HOST_CAPTCHA_ENABLED: 'false', PLAYER_CAPTCHA_ENABLED: 'true' })[name],
      },
    });
    await expect(requirePlayerCaptcha(options)).rejects.toMatchObject({ status: 428 });
    await expect(requirePlayerCaptcha({ user: account, sessionId: 'a' })).resolves.toBeUndefined();
    expect(await verifyHostCaptcha({ ...options, body: {} })).toMatchObject({ required: false, receipt: null });
    expect(await verifyHostCaptcha({ ...options, body: { purpose: 'join' } })).toEqual({ required: true });
    const { receipt } = await verifyHostCaptcha({
      ...options,
      body: { purpose: 'join', captchaToken: 'challenge' },
    });
    await expect(requirePlayerCaptcha({ ...options, receipt })).resolves.toBeUndefined();
  });

  it('requires a signed receipt for creation, and verifies a challenge once without sliding its expiry', async () => {
    await expect(requireHostCaptcha(options)).rejects.toMatchObject({ status: 428 });
    expect(await verifyHostCaptcha({ ...options, body: {} })).toEqual({ required: true });
    const verified = await verifyHostCaptcha({ ...options, body: { captchaToken: 'challenge' } });
    await expect(requireHostCaptcha({ ...options, receipt: verified.receipt })).resolves.toBeUndefined();
    const cached = await verifyHostCaptcha({ ...options, body: { receipt: verified.receipt } });
    expect(cached.expiresAt).toBe(verified.expiresAt);
    expect(fetch).toHaveBeenCalledOnce();
    const payload = JSON.parse(fetch.mock.calls[0][1].body);
    expect(payload).toEqual({ secret: 'test-secret', response: 'challenge' });
  });

  it('rejects tampering, expiry, another identity, and a replacement session', async () => {
    const verified = await verifyHostCaptcha({ ...options, body: { captchaToken: 'challenge' } });
    const [payload, signature] = verified.receipt.split('.');
    for (const changed of [
      { ...options, receipt: `${payload}.bad` },
      { ...options, receipt: `bad.${signature}` },
      { ...options, receipt: verified.receipt, user: { ...guest, id: 'other' } },
      { ...options, receipt: verified.receipt, sessionId: 'new-session' },
    ])
      await expect(requireHostCaptcha(changed)).rejects.toMatchObject({ status: 428 });
    vi.useFakeTimers();
    vi.setSystemTime(verified.expiresAt);
    await expect(requireHostCaptcha({ ...options, receipt: verified.receipt })).rejects.toMatchObject({ status: 428 });
  });

  it('carries anonymous email verification into its confirmed account without trusting unconfirmed recipients', async () => {
    const first = await verifyHostCaptcha({
      ...options,
      body: { captchaToken: 'challenge', email: 'Host@example.com' },
    });
    const adopted = await verifyHostCaptcha({
      user: account,
      sessionId: 'account-session',
      body: { receipt: first.receipt },
    });
    expect(adopted.required).toBe(false);
    expect(adopted.expiresAt).toBe(first.expiresAt);
    expect(fetch).toHaveBeenCalledOnce();
    for (const user of [
      { ...account, email: 'other@example.com' },
      { ...account, email_confirmed_at: null },
      { ...account, is_anonymous: true },
    ]) {
      expect(await verifyHostCaptcha({ user, sessionId: 'account-session', body: { receipt: first.receipt } })).toEqual(
        { required: true },
      );
    }
    await expect(
      requireHostCaptcha({ user: account, sessionId: 'another-session', receipt: adopted.receipt }),
    ).rejects.toMatchObject({ status: 428 });
  });

  it.each([
    { success: false, action: 'host', hostname: 'localhost' },
    { success: true, action: 'join', hostname: 'localhost' },
    { success: true, action: 'host', hostname: 'attacker.example' },
  ])('rejects failed challenges and mismatched action/hostname: %j', async (result) => {
    fetch.mockResolvedValue({ ok: true, json: async () => result });
    await expect(verifyHostCaptcha({ ...options, body: { captchaToken: 'challenge' } })).rejects.toMatchObject({
      status: 400,
    });
  });

  it('fails explicitly on missing configuration or provider failures', async () => {
    vi.stubGlobal('Deno', { env: { get: (name) => (name === 'HOST_CAPTCHA_ENABLED' ? 'true' : undefined) } });
    await expect(requireHostCaptcha(options)).rejects.toMatchObject({ status: 503 });
    vi.stubGlobal('Deno', { env: { get: (name) => environment[name] } });
    fetch.mockRejectedValueOnce(new Error('Timeout'));
    await expect(verifyHostCaptcha({ ...options, body: { captchaToken: 'challenge' } })).rejects.toMatchObject({
      status: 503,
    });
    fetch.mockResolvedValueOnce({ ok: false });
    await expect(verifyHostCaptcha({ ...options, body: { captchaToken: 'challenge' } })).rejects.toMatchObject({
      status: 503,
    });
    fetch.mockResolvedValueOnce({
      ok: true,
      json: async () => {
        throw new Error('Invalid JSON');
      },
    });
    await expect(verifyHostCaptcha({ ...options, body: { captchaToken: 'challenge' } })).rejects.toMatchObject({
      status: 502,
    });
    await expect(verifyHostCaptcha({ user: guest, body: { captchaToken: 'challenge' } })).rejects.toMatchObject({
      status: 401,
    });
  });

  it('preserves existing hosting while enforcement is explicitly disabled for rollout', async () => {
    vi.stubGlobal('Deno', { env: { get: () => undefined } });
    expect(await verifyHostCaptcha({ ...options, body: {} })).toEqual({
      required: false,
      receipt: null,
      expiresAt: null,
    });
    await expect(requireHostCaptcha(options)).resolves.toBeUndefined();
    expect(fetch).not.toHaveBeenCalled();
  });
});
