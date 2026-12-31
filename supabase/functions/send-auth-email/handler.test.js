// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { createEmailHandler, transportOptions } from './handler.js';

const signingKey = Buffer.from('hook-signing-key-for-tests-only!');
const secret = `v1,whsec_${signingKey.toString('base64')}`;
const template = readFileSync(new URL('./host-sign-in.html', import.meta.url), 'utf8');
const environment = {
  HOST_CAPTCHA_ENABLED: 'true',
  TURNSTILE_SECRET_KEY: 'test-secret',
  HOST_CAPTCHA_SIGNING_SECRET: 'test-signing-secret-with-at-least-32-characters',
  TURNSTILE_ALLOWED_HOSTNAMES: 'localhost',
};
const payload = (overrides = {}) =>
  JSON.stringify({
    user: { email: 'host@example.com' },
    email_data: {
      token: '123456',
      token_hash: 'hash',
      redirect_to: 'https://example.com/app/',
      email_action_type: 'magiclink',
      ...overrides,
    },
  });

async function signedRequest(body, { timestamp = Math.floor(Date.now() / 1000), signedBody = body } = {}) {
  const key = await crypto.subtle.importKey('raw', signingKey, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const signature = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`id.${timestamp}.${signedBody}`));
  return new Request('http://localhost/send-auth-email', {
    method: 'POST',
    headers: {
      'webhook-id': 'id',
      'webhook-timestamp': String(timestamp),
      'webhook-signature': `v1,${Buffer.from(signature).toString('base64')}`,
    },
    body,
  });
}

function setup({ approved = true } = {}) {
  const query = {
    delete: vi.fn(() => query),
    eq: vi.fn(() => query),
    gt: vi.fn(() => query),
    select: vi.fn(async () => ({ data: approved ? [{}] : [], error: null })),
  };
  const service = { from: vi.fn(() => query) };
  const send = vi.fn(async () => {});
  const handler = createEmailHandler({
    service,
    send,
    loadTemplate: async () => template,
    secret,
    supabaseUrl: 'https://project.supabase.co',
  });
  return { handler, send, query };
}

beforeEach(() => {
  vi.stubGlobal('Deno', { env: { get: (name) => environment[name] } });
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('send-auth-email hook', () => {
  it.each([
    [undefined, true, false],
    ['465', true, false],
    ['587', false, true],
  ])('never sends SMTP credentials unencrypted on port %s', (port, secure, requireTLS) => {
    const settings = { SMTP_PORT: port, SMTP_USER: 'resend', SMTP_PASS: 'key' };

    expect(transportOptions((name) => settings[name])).toMatchObject({ secure, requireTLS });
  });

  it('consumes an approval and sends the sign-in link and code', async () => {
    const { handler, send, query } = setup();
    expect((await handler(await signedRequest(payload()))).status).toBe(200);
    expect(query.delete).toHaveBeenCalled();
    expect(query.eq.mock.calls[0][1]).not.toContain('host@example.com');
    const { to, html } = send.mock.calls[0][0];
    expect(to).toBe('host@example.com');
    expect(html).toContain('123456');
    expect(html).toContain(
      'https://project.supabase.co/auth/v1/verify?token=hash&amp;type=magiclink&amp;redirect_to=https%3A%2F%2Fexample.com%2Fapp%2F',
    );
    expect(html).not.toContain('{{');
  });

  it('refuses addresses that did not pass verification in the app', async () => {
    const { handler, send } = setup({ approved: false });
    const response = await handler(await signedRequest(payload()));
    expect(response.status).toBe(403);
    expect((await response.json()).error).toMatchObject({ http_code: 403 });
    expect(send).not.toHaveBeenCalled();
  });

  it('rejects forged or stale calls and non-sign-in emails without consuming an approval', async () => {
    const { handler, send, query } = setup();
    const forged = await signedRequest(payload(), { signedBody: 'other' });
    const stale = await signedRequest(payload(), { timestamp: Math.floor(Date.now() / 1000) - 600 });
    expect((await handler(forged)).status).toBe(401);
    expect((await handler(stale)).status).toBe(401);
    expect((await handler(await signedRequest(payload({ email_action_type: 'recovery' })))).status).toBe(403);
    expect(query.delete).not.toHaveBeenCalled();
    expect(send).not.toHaveBeenCalled();
  });

  it('sends without an approval when host verification is off', async () => {
    vi.stubGlobal('Deno', { env: { get: () => undefined } });
    const { handler, send, query } = setup({ approved: false });
    expect((await handler(await signedRequest(payload()))).status).toBe(200);
    expect(query.delete).not.toHaveBeenCalled();
    expect(send).toHaveBeenCalledOnce();
  });

  it('reports an SMTP failure without logging the recipient or code', async () => {
    const { handler, send } = setup();
    send.mockRejectedValue(Object.assign(new Error('host@example.com 123456'), { code: 'EAUTH' }));
    expect((await handler(await signedRequest(payload()))).status).toBe(500);
    expect(console.error).toHaveBeenCalledWith('send-auth-email failed:', 'EAUTH');
  });
});
