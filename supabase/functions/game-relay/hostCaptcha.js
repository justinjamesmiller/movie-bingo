import { isVerifiedHostAccount } from '../../../src/utils/hostAccount.js';

const LIFETIME_MS = 12 * 60 * 60 * 1000;
const encoder = new TextEncoder();
const failure = (message, status) => Object.assign(new Error(message), { status });

function settings(flag = 'HOST_CAPTCHA_ENABLED') {
  const env = globalThis.Deno?.env;
  if (env?.get(flag) !== 'true') return null;
  const secret = env.get('TURNSTILE_SECRET_KEY');
  const signingSecret = env.get('HOST_CAPTCHA_SIGNING_SECRET');
  const hostnames = (env.get('TURNSTILE_ALLOWED_HOSTNAMES') || '')
    .split(',')
    .map((host) => host.trim())
    .filter(Boolean);
  if (!secret || !signingSecret || signingSecret.length < 32 || !hostnames.length) {
    throw failure('Human verification is not configured. Please contact the maintainer.', 503);
  }
  return { secret, signingSecret, hostnames };
}

function encode(bytes) {
  return btoa(String.fromCharCode(...bytes))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replaceAll('=', '');
}

function decode(text) {
  return Uint8Array.from(atob(text.replaceAll('-', '+').replaceAll('_', '/')), (character) => character.charCodeAt(0));
}

async function key(config) {
  return crypto.subtle.importKey(
    'raw',
    encoder.encode(config.signingSecret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify'],
  );
}

async function emailTag(config, email) {
  return encode(
    new Uint8Array(
      await crypto.subtle.sign('HMAC', await key(config), encoder.encode(`email:${email.trim().toLowerCase()}`)),
    ),
  );
}

async function sign(config, grant) {
  const payload = encode(encoder.encode(JSON.stringify(grant)));
  const signature = await crypto.subtle.sign('HMAC', await key(config), encoder.encode(`host-captcha:v1:${payload}`));
  return `${payload}.${encode(new Uint8Array(signature))}`;
}

async function readGrant(config, receipt, user, sessionId) {
  if (typeof receipt !== 'string' || receipt.length > 2048 || !sessionId) return null;
  let grant;
  let signature;
  const [payload, signed, extra] = receipt.split('.');
  if (!payload || !signed || extra) return null;
  try {
    grant = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(decode(payload)));
    signature = decode(signed);
  } catch {
    return null; // Untrusted receipts may contain arbitrary bytes, not JSON.
  }
  if (
    !grant ||
    typeof grant.sub !== 'string' ||
    typeof grant.sid !== 'string' ||
    typeof grant.anonymous !== 'boolean' ||
    typeof grant.email !== 'string' ||
    !Number.isSafeInteger(grant.expiresAt) ||
    grant.expiresAt <= Date.now() ||
    grant.expiresAt > Date.now() + LIFETIME_MS ||
    !(await crypto.subtle.verify('HMAC', await key(config), signature, encoder.encode(`host-captcha:v1:${payload}`)))
  )
    return null;
  if (grant.sub === user.id && grant.sid === sessionId) return grant;
  // A magic link replaces the anonymous session. Only its verified recipient may adopt this grant.
  if (
    grant.anonymous &&
    grant.sub !== user.id &&
    grant.email &&
    isVerifiedHostAccount(user) &&
    grant.email === (await emailTag(config, user.email))
  )
    return grant;
  return null;
}

export async function requireHostCaptcha({ receipt, user, sessionId }) {
  const config = settings();
  if (!config) return;
  if (!(await readGrant(config, receipt, user, sessionId))) {
    throw failure('Please verify that you are human before creating a game.', 428);
  }
}

/** Off unless PLAYER_CAPTCHA_ENABLED is "true". Verified host accounts are not challenged. */
export async function requirePlayerCaptcha({ receipt, user, sessionId }) {
  const config = settings('PLAYER_CAPTCHA_ENABLED');
  if (!config || isVerifiedHostAccount(user)) return;
  if (!(await readGrant(config, receipt, user, sessionId))) {
    throw failure('Please verify that you are human before joining this game.', 428);
  }
}

/** Key linking a verified request to the sign-in email hook, or null when host verification is off. */
export async function signInEmailKey(email) {
  const config = settings();
  return config ? emailTag(config, email) : null;
}

export async function verifyHostCaptcha({ body, user, sessionId }) {
  const config = settings(body.purpose === 'join' ? 'PLAYER_CAPTCHA_ENABLED' : 'HOST_CAPTCHA_ENABLED');
  if (!config) return { required: false, receipt: null, expiresAt: null };
  if (!sessionId) throw failure('Could not verify your sign-in session. Please sign in again.', 401);
  let grant = await readGrant(config, body.receipt, user, sessionId);
  if (!grant) {
    if (!body.captchaToken) return { required: true };
    let response;
    try {
      response = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ secret: config.secret, response: body.captchaToken }),
        signal: AbortSignal.timeout(5000),
      });
    } catch {
      throw failure('Could not reach human verification. Please retry.', 503);
    }
    if (!response.ok) throw failure('Human verification is temporarily unavailable. Please retry.', 503);
    let result;
    try {
      result = await response.json();
    } catch {
      throw failure('Could not read the human verification response. Please retry.', 502);
    }
    if (!result?.success || result.action !== 'host' || !config.hostnames.includes(result.hostname)) {
      throw failure('Human verification failed or expired. Please try a new challenge.', 400);
    }
    grant = { expiresAt: Date.now() + LIFETIME_MS };
  }
  const renewed = {
    sub: user.id,
    sid: sessionId,
    anonymous: user.is_anonymous === true,
    email: body.email ? await emailTag(config, body.email) : grant.email || '',
    expiresAt: grant.expiresAt,
  };
  return { required: false, receipt: await sign(config, renewed), expiresAt: renewed.expiresAt };
}
