import { signInEmailKey } from '../game-relay/hostCaptcha.js';

const SUBJECT = 'Your Movie Bingo sign-in link';
const SIGN_IN_TYPES = new Set(['signup', 'magiclink', 'email']);
const TOLERANCE_SECONDS = 5 * 60;
const encoder = new TextEncoder();

const respond = (body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
// Supabase Auth reads this shape and passes the message back to the app.
const reject = (message, status) => respond({ error: { http_code: status, message } }, status);

const fromBase64 = (text) => Uint8Array.from(atob(text), (character) => character.charCodeAt(0));

/** Verifies the Standard Webhooks signature Supabase Auth puts on every hook call. */
export async function verifySignature({ payload, headers, secret, now = Date.now() }) {
  const id = headers.get('webhook-id');
  const timestamp = headers.get('webhook-timestamp');
  const signatures = headers.get('webhook-signature');
  if (!id || !timestamp || !signatures) return false;
  if (!(Math.abs(now / 1000 - Number(timestamp)) <= TOLERANCE_SECONDS)) return false;
  const key = await crypto.subtle.importKey(
    'raw',
    fromBase64(secret.replace(/^v1,/, '').replace(/^whsec_/, '')),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['verify'],
  );
  const content = encoder.encode(`${id}.${timestamp}.${payload}`);
  for (const entry of signatures.split(' ')) {
    const [version, signature] = entry.split(',');
    if (version !== 'v1' || !signature) continue;
    let bytes;
    try {
      bytes = fromBase64(signature);
    } catch {
      continue;
    }
    if (await crypto.subtle.verify('HMAC', key, bytes, content)) return true;
  }
  return false;
}

export function transportOptions(env) {
  const port = Number(env('SMTP_PORT') || 2465);
  const user = env('SMTP_USER');
  // These ports are encrypted from the start; others must upgrade with STARTTLS before logging in.
  const secure = port === 465 || port === 2465;
  // Supabase gives hooks five seconds in total.
  return {
    host: env('SMTP_HOST'),
    port,
    secure,
    requireTLS: !!user && !secure,
    ...(user && { auth: { user, pass: env('SMTP_PASS') } }),
    connectionTimeout: 3000,
    greetingTimeout: 3000,
    socketTimeout: 4000,
  };
}

export function renderEmail(template, { token, url }) {
  const link = url.replaceAll('&', '&amp;');
  return template.replaceAll('{{ .ConfirmationURL }}', link).replaceAll('{{ .Token }}', token);
}

async function consumeApproval(service, email) {
  const emailHash = await signInEmailKey(email);
  if (!emailHash) return true;
  const { data, error } = await service
    .from('bingo_email_approvals')
    .delete()
    .eq('email_hash', emailHash)
    .gt('expires_at', new Date().toISOString())
    .select('email_hash');
  if (error) throw new Error('Could not check email approval.');
  return data.length > 0;
}

export function createEmailHandler({ service, send, loadTemplate, secret, supabaseUrl }) {
  return async (request) => {
    if (request.method !== 'POST') return reject('Method not allowed.', 405);
    if (!secret) return reject('Email sending is not configured.', 500);
    const payload = await request.text();
    try {
      if (!(await verifySignature({ payload, headers: request.headers, secret }))) {
        return reject('Invalid hook signature.', 401);
      }
      const { user, email_data: data } = JSON.parse(payload);
      if (!SIGN_IN_TYPES.has(data?.email_action_type) || !user?.email || !/^\d{6,10}$/.test(data.token)) {
        return reject('Movie Bingo only sends sign-in emails.', 403);
      }
      if (!(await consumeApproval(service, user.email))) {
        return reject('Request your sign-in email from Movie Bingo and complete human verification.', 403);
      }
      const url = new URL('/auth/v1/verify', supabaseUrl);
      url.search = new URLSearchParams({
        token: data.token_hash,
        type: data.email_action_type,
        redirect_to: data.redirect_to,
      });
      const html = renderEmail(await loadTemplate(), { token: data.token, url: url.href });
      await send({ to: user.email, subject: SUBJECT, html });
      return respond({});
    } catch (error) {
      // Never log the payload: it contains the recipient and one-time sign-in code.
      console.error('send-auth-email failed:', error?.code || error?.name || 'Error');
      return reject('Could not send the sign-in email. Please try again shortly.', 500);
    }
  };
}
