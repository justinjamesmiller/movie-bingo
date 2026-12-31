const operations = new Set([
  'create',
  'verify-host',
  'join',
  'publish',
  'heartbeat',
  'join-status',
  'leave',
  'cancel-join',
  'claim-seat',
  'recover-host',
  'list-host-games',
  'resume-host-game',
  'recommend-tropes',
  'report-problem',
  'set-host-recovery-password',
  'delete-game',
]);

const discordAlertEvents = new Set(['relay_budget_unavailable', 'relay_operation_failed', 'relay_delivery_pending']);
const discordAlertCooldownMs = 5 * 60 * 1000;
const lastDiscordAlertAt = new Map();

function postDiscordNotification(webhookUrl, payload) {
  return globalThis.fetch(webhookUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...payload, allowed_mentions: { parse: [] } }),
    signal: AbortSignal.timeout(3000),
  });
}

function sendDiscordNotification(webhookUrl, content, failureEvent) {
  const task = Promise.resolve()
    .then(() => postDiscordNotification(webhookUrl, { content }))
    .then((response) => {
      if (!response.ok) console.error(JSON.stringify({ event: failureEvent, status: response.status }));
    })
    .catch(() => console.error(JSON.stringify({ event: failureEvent })));

  const edgeRuntime = globalThis.EdgeRuntime;
  if (typeof edgeRuntime?.waitUntil === 'function') edgeRuntime.waitUntil(task);
  else void task;
}

function scheduleDiscordAlert(eventData) {
  if (!discordAlertEvents.has(eventData.event)) return;
  const webhookUrl = globalThis.Deno?.env?.get?.('DISCORD_ALERT_WEBHOOK_URL');
  if (typeof webhookUrl !== 'string' || !webhookUrl.startsWith('https://discord.com/api/webhooks/')) return;

  const cooldownKey = `${eventData.event}:${eventData.operation}`;
  const now = Date.now();
  if (now - (lastDiscordAlertAt.get(cooldownKey) ?? -Infinity) < discordAlertCooldownMs) return;
  lastDiscordAlertAt.set(cooldownKey, now);

  const details = [
    `**Movie/TV Trope Bingo: ${eventData.event}**`,
    `Operation: ${eventData.operation} | Status: ${eventData.status}`,
    ...(eventData.phase ? [`Phase: ${eventData.phase}`] : []),
    ...(Number.isSafeInteger(eventData.retryAfterSeconds) ? [`Retry after: ${eventData.retryAfterSeconds}s`] : []),
    ...(Number.isSafeInteger(eventData.elapsedMs) ? [`Elapsed: ${eventData.elapsedMs}ms`] : []),
  ];
  sendDiscordNotification(webhookUrl, details.join('\n'), 'relay_discord_alert_failed');
}

function discordText(value) {
  return value
    .replace(/[\p{Cc}\s]+/gu, ' ')
    .slice(0, 240)
    .replace(/[\\`*_~|>[\]()]/g, '\\$&');
}

function discordThreadDestination(webhookUrl, threadId) {
  if (
    typeof webhookUrl !== 'string' ||
    !webhookUrl.startsWith('https://discord.com/api/webhooks/') ||
    (threadId && !/^\d{17,20}$/.test(threadId))
  ) {
    return null;
  }
  const destination = new URL(webhookUrl);
  if (threadId) destination.searchParams.set('thread_id', threadId);
  return destination;
}

export function reportGameCreated(state, hostPlayerId, expiresAt) {
  const environment = globalThis.Deno?.env;
  const webhookUrl = environment?.get('DISCORD_ALERT_WEBHOOK_URL');
  const threadId = environment?.get('DISCORD_GAME_THREAD_ID');
  if (!webhookUrl) return;
  const destination = discordThreadDestination(webhookUrl, threadId);
  if (!destination) {
    console.error(JSON.stringify({ event: 'relay_discord_game_configuration_invalid' }));
    return;
  }

  const details = [
    '**New Movie/TV Trope Bingo game**',
    `Host: ${discordText(state.players[hostPlayerId].name)}`,
    `Game code: ${state.code}`,
    `Movie: ${discordText(state.movie?.title || 'Not selected')}`,
    `Genres: ${discordText(state.genres.join(', '))}`,
    `Unique tropes: ${new Set(state.tropePool).size} | Free center: ${state.freeSpace ? 'Yes' : 'No'}`,
    `Hosting: ${state.accountHosted ? 'Account' : 'Guest'}`,
    `Created (UTC): ${new Date().toISOString()}`,
    `Expires (UTC): ${expiresAt}`,
  ];
  sendDiscordNotification(destination.toString(), details.join('\n'), 'relay_discord_game_delivery_failed');
}

export async function sendTropeRecommendation({ text, email, playerName, code, submissionId, part }) {
  const environment = globalThis.Deno?.env;
  const webhookUrl = environment?.get('DISCORD_ALERT_WEBHOOK_URL');
  const threadId = environment?.get('DISCORD_TROPE_THREAD_ID');
  const destination = discordThreadDestination(webhookUrl, threadId);
  if (!destination) {
    console.error(JSON.stringify({ event: 'relay_discord_trope_configuration_invalid' }));
    throw Object.assign(new Error('Trope recommendations are temporarily unavailable. Please try again later.'), {
      status: 503,
    });
  }
  destination.searchParams.set('wait', 'true');
  const content = [
    '**Permanent trope recommendations**',
    `Player: ${discordText(playerName)} | Game: ${code}`,
    `Reply email: ${email || 'Not provided'}`,
    `Submission: ${submissionId} | Part: ${part}`,
    `Submitted (UTC): ${new Date().toISOString()}`,
  ].join('\n');
  let response;
  try {
    response = await postDiscordNotification(destination.toString(), {
      content,
      embeds: [{ description: text }],
    });
  } catch {
    console.error(JSON.stringify({ event: 'relay_discord_trope_delivery_failed' }));
    throw new Error(
      'Could not confirm Discord delivery. Please try again; a duplicate may appear if delivery timed out.',
    );
  }
  if (!response.ok) {
    console.error(JSON.stringify({ event: 'relay_discord_trope_delivery_failed', status: response.status }));
    throw Object.assign(
      new Error(
        response.status === 429
          ? 'Discord is receiving requests too quickly. Wait a moment and retry your unsent text.'
          : 'Discord could not accept your recommendations. Please retry your unsent text.',
      ),
      { status: response.status === 429 ? 429 : 502 },
    );
  }
}

export async function sendProblemReport({ text, details, email, playerName, code }) {
  const environment = globalThis.Deno?.env;
  const destination = discordThreadDestination(
    environment?.get('DISCORD_ALERT_WEBHOOK_URL'),
    environment?.get('DISCORD_REPORT_THREAD_ID'),
  );
  if (!destination) {
    console.error(JSON.stringify({ event: 'relay_discord_report_configuration_invalid' }));
    throw Object.assign(new Error('Problem reports are temporarily unavailable. Please try again later.'), {
      status: 503,
    });
  }
  destination.searchParams.set('wait', 'true');
  const content = [
    '**Problem report**',
    playerName ? `Player: ${discordText(playerName)} | Game: ${code}` : 'Player: not in a verified game',
    `Reply email: ${email || 'Not provided'}`,
    `Submitted (UTC): ${new Date().toISOString()}`,
  ].join('\n');
  let response;
  try {
    response = await postDiscordNotification(destination.toString(), {
      content,
      embeds: [{ description: text }, { description: `\`\`\`\n${details.replaceAll('`', "'")}\n\`\`\`` }],
    });
  } catch {
    console.error(JSON.stringify({ event: 'relay_discord_report_delivery_failed' }));
    throw new Error('Could not confirm delivery. Please try again; a duplicate may appear if delivery timed out.');
  }
  if (!response.ok) {
    console.error(JSON.stringify({ event: 'relay_discord_report_delivery_failed', status: response.status }));
    throw Object.assign(new Error('Your report could not be delivered. Please try again in a moment.'), {
      status: response.status === 429 ? 429 : 502,
    });
  }
}

export function reportSecurityEvent(event, operation, status, extra = {}) {
  const eventData = {
    event,
    operation: operations.has(operation) ? operation : 'invalid',
    status,
    ...(Number.isSafeInteger(extra.retryAfterSeconds) && { retryAfterSeconds: extra.retryAfterSeconds }),
    ...(Number.isSafeInteger(extra.elapsedMs) && extra.elapsedMs >= 0 && { elapsedMs: extra.elapsedMs }),
    ...(['authentication', 'body_read', 'budget', 'validation', 'database', 'commit', 'broadcast'].includes(
      extra.phase,
    ) && { phase: extra.phase }),
  };
  console.warn(JSON.stringify(eventData));
  scheduleDiscordAlert(eventData);
}
