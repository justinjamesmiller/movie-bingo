# Security Operations

## Deployment Order

Apply all pending migrations before deploying the matching relay, including
`202610080003_reliable_game_actions.sql`, `202610090001_noop_action_receipts.sql`,
`202612230001_host_accounts.sql`, and `202612310001_email_approvals.sql` in order after their earlier prerequisites. Never deploy a relay that depends
on missing RPCs: budget checks intentionally fail closed. For the current host-verification rollout, deploy the
updated relay with `HOST_CAPTCHA_ENABLED=false`, then the configured frontend, then enable/redeploy the relay.
The client calls `verify-host` even when enforcement is disabled, so it needs the updated relay before publication.
Coordinate reloads for older clients when changing relay protocols. Run live smoke checks only after deployment.
Current local tests are not evidence that the linked production project has these changes.
Publishing, migrations, cloud Auth/CAPTCHA settings, alert destinations, and live verification are separate operator
actions; none are enabled automatically by the local test suite. See the README's Testing section for the isolated
browser and real-entrypoint test commands.

The current Supabase CLI defaults `db push` to the local database, even when a hosted project is linked.
For hosted schema updates, check `npx supabase migration list --remote`, preview with
`npx supabase db push --remote --dry-run --skip-vault`, then apply with
`npx supabase db push --remote --skip-vault`. Confirm the printed project matches the deployed frontend.
The `--skip-vault` flag leaves Vault secrets unchanged; this is a migration operation, not a secret update.

### Release Verification Checklist

- Confirm the intended hosted project, all pending migrations, and matching `game-relay` and `movie-lookup` deployments
  (plus `send-auth-email` if its hook is enabled).
- Verify anonymous sign-in, signup limits, private Realtime access, and active-membership RLS policies.
- If enabling host CAPTCHA, verify matching Turnstile site/secret keys, allowed hostnames, the signing secret, and
  guest/account hosting plus email-link receipt reuse. Keep Supabase Auth-wide CAPTCHA disabled for the host-only design.
- Confirm OMDb, service-role, and alert secrets remain server-side; check JWT expiry in the actual Auth settings.
- Configure and verify monitoring/alerts, and review request, Auth, storage, and Realtime quotas.
- Run repository coverage checks and the isolated browser regressions, then separately authorized live smoke checks.
- Playtest on real phones with background/resume, Wi-Fi/cellular transitions, and the expected group size.

These are operator checks, not settings that CI changes or proves. Do not run the hosted smoke script against
the fully local Docker stack; it requires a hosted test project and Management API access for cleanup. The current
script creates rooms without a Turnstile proof or receipt, so use a separate hosted test project with host CAPTCHA
disabled for those checks. Never disable production protection to run the script; test enabled CAPTCHA manually in
the app. CI and Pages run isolated browser regressions; release verification runs coverage and a build. None of
these workflows migrate or deploy the Edge Functions.

## Content Security Policy

Production builds add a policy meta tag from `scripts/content-security-policy.js` that limits which scripts run and
where the page can connect. Add any new outside service there, or the published site will block it while `npm run dev`
still works. Check new ones with `npm run build && npm run preview` and watch the browser console.

## Dependency updates

Dependabot opens weekly pull requests for GitHub Actions and npm packages. It does not edit the `npm:` versions under
`supabase/functions`; if the version test fails for `supabase-js` or `zod`, update those to match `package.json`, then
redeploy the functions after merging.

## Monitor

In Supabase Logs Explorer, filter game-relay function logs by these structured `event` values:

- `relay_rate_limited`: inspect bursts and sustained 429s; alert on sustained legitimate-player throttling.
- `relay_budget_unavailable` and `relay_operation_failed`: investigate immediately when recurring.
- `relay_payload_rejected`: sustained 400/408/413 traffic can indicate malformed clients or abuse.
- `relay_operation_rejected`: distinguish expected access denial from a release compatibility failure.
- `relay_delivery_pending`: the action saved successfully but broadcast delivery failed. Do not replay it as a new action.
- `relay_slow_request`: requests taking at least 1.5 seconds; compare cold starts with sustained latency.
- `relay_phase_timing`: 5%-sampled phase durations for authentication, body reads, budget/schema checks, database
  reads, commits, and broadcast delivery. Compare p50/p95 per phase without logging user IDs or payloads.

Events exclude tokens, passwords, room state, names, and authenticated user IDs. Keep alert destinations private.
Configure alert thresholds/destinations in your monitoring provider; the repository does not pretend an external
alert is active without that configuration. Review global request budgets in the SQL Editor, not through browser roles:

```sql
select subject, requests, window_started_at
from public.bingo_relay_request_budget
where subject like 'global:%';
```

Alert before daily budgets reach 90% of their configured limits. Review room/receipt growth and cleanup alongside
request counts; rate-limit ceilings are not a guarantee that free-tier resource budgets cannot be exceeded.

### Discord Critical Alerts

For direct, best-effort notifications without a third-party log-drain account, create a private Discord channel and
channel webhook, then store its URL as the Supabase Edge Function secret `DISCORD_ALERT_WEBHOOK_URL` (Dashboard
Project Settings → Edge Functions → Secrets). Never put the webhook URL in frontend environment files, browser code,
source control, or chat. For local functions, use only the ignored `supabase/functions/.env`; configured local
webhooks still post real messages. Deploy/restart `game-relay` after setting the secret; no database migration is required.

The relay continues writing every structured event to its logs. Discord delivery is limited to unavailable budgets,
failed operations, and pending broadcast delivery; rate limits, expected payload/authorization rejections, and sampled
timing events remain logs-only to reduce noise. Identical event/operation alerts are throttled for five minutes per
warm function instance. Delivery runs with `EdgeRuntime.waitUntil`, has a three-second timeout, disables Discord
mentions, and cannot change the relay response. Delivery is best-effort, not a durable queue or global deduplication
system; use a managed log drain and alert provider if you need durable delivery, cross-instance aggregation,
escalation, or threshold windows. Verify the setup with a controlled failure in a staging project and confirm the
alert arrives without exposing the webhook URL.

### Discord Game Creation Notifications

Successful game creation is announced in the same private Discord channel for both local and online games, using
the existing `DISCORD_ALERT_WEBHOOK_URL` setting. No environment flag, origin allowlist, database migration, or
frontend change is needed. If the webhook is already configured for the relay, no additional configuration is
required; otherwise provide that same server-only secret in the hosted project or local Edge Function environment.
Never place it in a browser-exposed environment variable. Deploy/restart `game-relay` to load the updated code.

To send new-game announcements to their own thread, create a thread under the existing webhook's Discord channel
and set the optional server-only `DISCORD_GAME_THREAD_ID` to that thread's ID. For local testing, add it to the
ignored `supabase/functions/.env`; for hosted games, set it in Edge Functions → Secrets. Restart/deploy the relay
after configuring it. Without this setting, announcements keep using the webhook's existing destination.
This is independent of `DISCORD_TROPE_THREAD_ID`, and diagnostics continue using the original webhook destination.
An invalid game thread ID is logged and the announcement is skipped rather than sent to the wrong destination;
game creation still succeeds.

An announcement is scheduled only after both the room and host membership are saved. It includes the host's display
name, game code, selected movie title (if any), genres, unique trope count, free-center setting, guest/account hosting
mode, and UTC creation/expiry times. It never includes IP addresses, email addresses, user IDs, passwords, tokens,
or boards. Host names and movie titles are escaped and bounded, and Discord mentions are disabled. Treat the channel
as private: game codes allow joining, and display names/movie choices are shared with Discord.

Unlike critical alerts, game announcements have no five-minute cooldown: each successful creation schedules its own
message. They share the existing three-second timeout and background delivery; Discord failures cannot prevent
hosting. Delivery is best-effort, without retries or a durable queue. Monitor `relay_discord_game_delivery_failed`
and `relay_discord_game_configuration_invalid` in Edge Function logs. After an authorized deployment/restart,
create both an online and local test game and confirm their details arrive. Automated tests use a mocked webhook
and do not contact Discord.

### Permanent Trope Recommendations

Menu → Recommend Permanent Tropes accepts one free-text submission with names, genre/sub-genre notes, explanations,
and examples in any format, plus an optional reply email. Every active player can submit before, during, or after
play in an unexpired game. The relay verifies the authenticated player's active membership and retrieves the
display name from the stored room; clients cannot impersonate another seat or choose a Discord destination.
Requests do not mutate game state or broadcast email addresses or recommendations to players.

The existing `DISCORD_ALERT_WEBHOOK_URL` is reused in local and hosted environments. To separate recommendations
from diagnostics, create a thread under that webhook's existing Discord channel, enable Discord Developer Mode,
copy the thread ID, and set the server-only Edge Function setting `DISCORD_TROPE_THREAD_ID` to that ID.
No new webhook or bot is required. Deploy/restart the relay after changing settings. Without a thread ID,
recommendations go to the webhook's existing destination. The app cannot create a text-channel thread using only a
webhook token; thread setup is an operator action.

Recommendations are labeled with player name, game code, UTC submission time, a random submission ID, and part
number. An email is included only when the player supplies it; the modal discloses sharing these details with the
maintainer through Discord. Keep the channel/thread private, limit access, establish appropriate retention, and
do not copy emails into shared game data or logs. Discord mentions are disabled.

There is no UI limit on the number of requested tropes or total text length. The client sends sequential parts of
at most 3,500 UTF-16 characters, without splitting a Unicode surrogate pair, within Discord's embed limits.
Existing relay budgets apply (the control-operation budget currently permits 30 requests per minute per user).
Unlike best-effort game announcements, each part waits for Discord's confirmed response before the client clears
it. Failed or rate-limited parts remain editable for retry; acknowledged parts are not resent. Missing configuration
returns an explicit error, not a false success. Monitor `relay_discord_trope_configuration_invalid` and
`relay_discord_trope_delivery_failed`. Delivery has a three-second timeout and no automatic retries or durable
deduplication; uncertain network timeouts can produce duplicate parts on manual retry. Submission IDs and part
numbers help identify them. Automated tests mock Discord; real thread delivery requires an authorized smoke test.

### Problem Reports

The 🐞 header button works on the landing screen and in a game, so players who cannot join or reconnect can still
report it. A report contains the player's description, an optional reply email, and a previewable set of details:
build, browser user agent, screen size, network status, game phase, and up to 30 recent connection, visibility, and
error events kept in the browser tab's `sessionStorage` (they survive a refresh and are only sent with a report). The
relay adds the player name and game code only after verifying an active seat.

To give reports their own thread, create one under the existing webhook's channel, copy its ID (Developer Mode),
and set the Edge Function setting `DISCORD_REPORT_THREAD_ID`. Without it, reports go to the webhook's existing
destination. Reports share the control-operation budget (30 per minute per user) and succeed only after Discord
confirms delivery. Monitor `relay_discord_report_configuration_invalid` and
`relay_discord_report_delivery_failed`.
Use the same server-only `DISCORD_ALERT_WEBHOOK_URL`, keep the channel/thread private, and restart/deploy
`game-relay` after changing thread settings. Descriptions are limited to 1,500 characters. The modal retains a
failed draft only while it is open; closing discards it. Reports and reply emails are not broadcast to players.
The client limits relay delivery requests to 15 seconds; failed reports keep the description for manual retry.
Malformed saved diagnostic entries are ignored so they cannot prevent reporting. As with recommendations,
uncertain timeouts may produce duplicate reports on retry. Automated tests cover report validation, missing
configuration, rate limits, delivery failure, and desktop/mobile UI submission without contacting Discord.

## Optional Host Accounts

### Host-only CAPTCHA

Cloudflare Turnstile verification applies to game creation and, within this app, sign-in email requests (link or code).
Joining, reconnecting, recovering an existing game, and ordinary gameplay never require this host challenge.
The relay enforces creation independently of the UI. It verifies the Turnstile response, `host` action and allowed
hostname, then issues a signed receipt bound to the authenticated session with a fixed 12-hour expiry.
Token refresh retains verification; a new session or expired receipt requires a fresh challenge.
Signing-secret rotation invalidates outstanding receipts. Sign-out clears the browser's saved receipt.
Receipt reuse requires the same browser/profile and app origin. Opening a magic link in an email app's separate
browser or on another device may require another challenge before hosting.

Before requesting a sign-in email, the app binds the receipt to the recipient without storing the email in the receipt.
Email sending waits for successful verification; failing or cancelling that check sends no email.
After sign-in, only that confirmed account can adopt the anonymous session's receipt, keeping its original expiry.
The app checks server status before sending each email or creating each game; cached browser data is never trusted
without signature, session/recipient and expiry validation.
Game creation still checks the receipt on the server, but a valid receipt avoids another CAPTCHA challenge.

**Direct email requests:** Supabase Auth CAPTCHA stays disabled so anonymous player joining stays CAPTCHA-free.
Without the [sign-in email hook](#sign-in-email-hook), direct calls to Supabase's public email endpoint can bypass
the app's check and are limited only by Auth rate limits. With the hook, Supabase asks our function to send every
auth email, and it sends only to an address that just passed verification.

### Sign-in email hook

The `send-auth-email` function replaces Supabase's built-in email sending. When `HOST_CAPTCHA_ENABLED=true`, the relay
records a single-use, five-minute approval (a keyed hash, not the address) each time the app verifies a recipient, and
the function refuses to send without one. It only sends sign-in and sign-up emails: password recovery, invites, and
email changes requested from the dashboard or API are refused.

1. Apply the migration and deploy both functions: `npx supabase db push --remote --skip-vault`, then
   `npx supabase functions deploy game-relay send-auth-email`.
2. Add Edge Function secrets `SMTP_HOST`, `SMTP_PORT` (`2465`; Supabase blocks outbound ports 25 and 587),
   `SMTP_USER`, `SMTP_PASS`, and `SMTP_FROM` (for example `Movie Bingo <sign-in@example.com>`). These are separate
   from the dashboard SMTP settings, which the hook does not use.
3. In **Authentication → Auth Hooks**, add a **Send Email** hook of type HTTPS pointing to
   `https://<project-ref>.supabase.co/functions/v1/send-auth-email`. Generate its secret, save the same value as the
   `SEND_EMAIL_HOOK_SECRET` function secret, then enable the hook.
4. Request a sign-in email from the app and check the link and the code. To roll back, disable the hook; Supabase
   returns to the dashboard SMTP settings and templates.

Function logs name only the failure type (for example `EAUTH` for rejected SMTP credentials), never the recipient
or code. Supabase allows the hook five seconds, so use an SMTP provider that responds quickly. Its Auth email rate
limits still apply.

### Player verification

`PLAYER_CAPTCHA_ENABLED` is off unless set to `true`. When on, the relay asks anyone taking a new seat to complete the
same Turnstile check, reused for 12 hours. Returning members, verified host accounts, and host recovery are not
challenged. It needs the same Turnstile settings as host verification, but works with or without it. Set it with
`npx supabase secrets set PLAYER_CAPTCHA_ENABLED=true`, after the matching frontend is published.

### Host CAPTCHA setup and rollout

1. Create a managed production Turnstile widget allowing `justinjamesmiller.github.io`.
   For manual local testing, create a separate managed development widget allowing `localhost` and `127.0.0.1`.
   Use each widget's matching real site/secret keys. Cloudflare's dummy keys return `example.com` and omit `action`,
   so this relay's strict hostname/action checks intentionally reject them. Automated tests mock those responses
   without contacting Cloudflare; do not weaken production validation to accept dummy keys.
2. Set the public `VITE_TURNSTILE_SITE_KEY` in your local frontend environment and the GitHub Actions repository
   variable `TURNSTILE_SITE_KEY` for Pages and release builds (Settings → Secrets and variables → Actions → Variables).
   Rebuild/restart the frontend after changing the key; it is build-time configuration.
   Never expose either server secret in a `VITE_` variable.
3. Set relay-only secrets `TURNSTILE_SECRET_KEY`, `HOST_CAPTCHA_SIGNING_SECRET` (a random value at least
   32 characters long), and `TURNSTILE_ALLOWED_HOSTNAMES` (comma-separated hostnames, no schemes or paths).
   Local settings belong in ignored `supabase/functions/.env`; hosted settings belong in Edge Function Secrets.
4. Deploy the relay with `HOST_CAPTCHA_ENABLED=false`, then deploy the configured frontend. Enable
   `HOST_CAPTCHA_ENABLED=true` and restart/redeploy the relay only after both are ready.
   Apply the `bingo_email_approvals` migration before deploying this relay. Disabled enforcement preserves existing hosting for rollout; enabled
   enforcement with missing configuration fails explicitly rather than bypassing CAPTCHA.
5. Verify guest/account hosting, email-link and code sign-in without a second challenge in the same browser/profile,
   refresh, sign-out, expiry, widget/network failures, and ordinary joining on the intended hosted project.
   Retry explicitly reloads a failed/expired widget; Cancel creates no game and sends no email link. An expired
   receipt or new session needs a fresh challenge, not a client-side expiry override.
   The hosting loader yields while the interactive CAPTCHA is open, keeping its Retry/Cancel controls accessible.
   Setup buttons remain disabled; the creation loader returns only after verification succeeds.

For a local function process, explicitly load settings with
`npx supabase functions serve --env-file supabase/functions/.env`. Set `VITE_TURNSTILE_SITE_KEY` to the development
widget's public key in the ignored root `.env.local`, with the matching secret and `localhost,127.0.0.1` allowed
hostnames in the function environment. Restart both processes after configuration changes.

Requests share the existing relay budgets; CAPTCHA does not replace signup or game-creation rate limits.
Turnstile's single-use proof is never reused: only our server-signed receipt is cached. Receipts and challenge
tokens stay out of game state, broadcasts, and logs. The widget loads only when the server requests a challenge.
Tests mock Cloudflare and never send real emails or change hosted protection settings.

Guest hosting remains available with or without a recovery password when email delivery is unavailable. Enable the
Email provider and confirmed sign-up for optional host accounts; configure reliable SMTP and exact production/local
redirect URLs before launch. Apply the host-account migration before deploying the relay and frontend.

The sign-in email includes both a magic link and a six-digit code. Update both hosted **Confirm sign up** and
**Magic link or OTP** templates from `supabase/functions/send-auth-email/host-sign-in.html`, preserving `{{ .ConfirmationURL }}` and
`{{ .Token }}`. Local template edits do not change the hosted templates. Test first-time and returning hosts separately,
using fresh emails for link and code checks: either option consumes the same one-time verification.
Installed Home Screen apps can use code entry to avoid signing into a separate email browser. The client calls
Supabase Auth `verifyOtp` with the same email and `type: 'email'`, creating the session in the current app context.
Code entry does not request another CAPTCHA or send another email; the original email request remains gated.
Supabase's expiry, single-use verification, and Auth rate limits remain authoritative. Never log codes or tokens.
No new database migration or relay operation is needed for code entry.

Account ownership is stored separately from client snapshots. Only the verified original account can list and resume
its unexpired host games; password recovery cannot bypass account ownership. Existing guest games retain their old
recovery path and are not automatically linked to an account. Verify guest creation, email-link/code sign-in, cross-device
account recovery, wrong-account rejection, and sign-out before a release. Email delivery is not exercised by the fake
backend browser harness and needs a separately authorized real-service smoke test.

## Anonymous Auth

Use the Supabase Auth dashboard/logs to monitor anonymous signups and signup rate-limit failures independently
of relay requests. Confirm the project's anonymous-signup IP limit is configured; shared households should still
be able to admit ten players. Relay limits do not prevent an attacker from creating Auth users directly.
The chosen host-only implementation does not send CAPTCHA tokens during anonymous player sign-in. Do not enable
Supabase Auth-wide mandatory CAPTCHA with this frontend: it would block ordinary joins and contradict the chosen
host-only design. Auth-wide signup protection would require a separate implementation and UX decision.
The linked project's Auth JWT expiry was
300 seconds at the last recorded live verification (2026-10-09); this setting is not managed by repository changes.
CAPTCHA provider keys and mandatory CAPTCHA were unconfigured at that verification. Recheck the intended project's
current Auth settings before deployment rather than treating these historical observations as current guarantees.

## Live Revocation Test

Use an isolated test room and two authenticated browser identities. Subscribe the first identity to the private
channel, then recover/kick that seat from the second session. Keep the first subscription open using a test client
that deliberately does not follow the app's disconnect instruction. Verify direct writes and reconnect are denied,
then attempt a private broadcast. Supabase caches channel authorization for the connection; removing membership does
not immediately evict an already-subscribed client. It can keep receiving broadcasts until it sends a new JWT or its
current JWT expires. The live smoke test observed this behavior. The app closes a compliant client's channel after
its next denied request, but that is not immediate server-side revocation. Set an appropriately short JWT lifetime
in Supabase Auth to bound stale access. The linked project used 300-second JWTs at the last recorded verification;
confirm its current setting, and remember that tokens already issued retain their original expiry. If immediate
confidentiality after seat revocation is required, use an
architecture with per-session revocable channel credentials or a transport with server-side forced disconnect;
rotating the room code alone is insufficient if the update is broadcast on the old channel.

## Retry Semantics

Updated clients send stable UUID action IDs. Server receipts are atomic with state saves and deduplicate retries
for a 24-hour retention window; rooms deleting or expiring also remove their receipts. Reusing an ID with different
content is rejected. Actions without IDs remain compatible but do not gain replay protection. A committed action
returns its authoritative state even if a notification fails. Other clients reconcile on subsequent snapshots and
heartbeats; the notification path is not a durable delivery queue.

Unchanged actions still save receipts but do not rewrite the room, increment its revision, or broadcast a snapshot.
View batches are included in action hashes and applied before the accompanying action. Actions without view batches
retain their original hash format so outstanding retries remain compatible across deployment.
