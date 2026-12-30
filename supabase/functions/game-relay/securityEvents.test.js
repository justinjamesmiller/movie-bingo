import { afterEach, describe, expect, it, vi } from 'vitest';
import { reportGameCreated, reportSecurityEvent, sendTropeRecommendation } from './securityEvents.js';

describe('privacy-safe security events', () => {
  it('logs only approved metadata and never payloads, identities or secrets', () => {
    const logger = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      reportSecurityEvent('relay_rate_limited', 'publish', 429, {
        retryAfterSeconds: 60,
        password: 'secret',
        userId: 'private',
        body: { name: 'Private name' },
      });
      expect(JSON.parse(logger.mock.calls[0][0])).toEqual({
        event: 'relay_rate_limited',
        operation: 'publish',
        status: 429,
        retryAfterSeconds: 60,
      });
      reportSecurityEvent('relay_payload_rejected', 'attacker-controlled-string', 400);
      expect(JSON.parse(logger.mock.calls[1][0]).operation).toBe('invalid');
    } finally {
      logger.mockRestore();
    }
  });

  it('sends only high-signal events to the configured Discord webhook in the background', async () => {
    const webhookUrl = 'https://discord.com/api/webhooks/test/token';
    const tasks = [];
    const waitUntil = vi.fn((task) => tasks.push(task));
    const discordFetch = vi.fn().mockResolvedValue({ ok: true, status: 204 });
    vi.stubGlobal('Deno', {
      env: {
        get: (name) =>
          ({
            DISCORD_ALERT_WEBHOOK_URL: webhookUrl,
            DISCORD_GAME_THREAD_ID: '123456789012345678',
            DISCORD_TROPE_THREAD_ID: '223456789012345678',
          })[name],
      },
    });
    vi.stubGlobal('EdgeRuntime', { waitUntil });
    vi.stubGlobal('fetch', discordFetch);
    const logger = vi.spyOn(console, 'warn').mockImplementation(() => {});

    try {
      reportSecurityEvent('relay_operation_failed', 'publish', 500, {
        phase: 'database',
        userId: 'private-user',
        password: 'private-password',
      });
      reportSecurityEvent('relay_operation_failed', 'publish', 500);
      reportSecurityEvent('relay_payload_rejected', 'publish', 400);
      reportSecurityEvent('relay_rate_limited', 'publish', 429);
      expect(waitUntil).toHaveBeenCalledOnce();
      await tasks[0];

      expect(discordFetch).toHaveBeenCalledOnce();
      expect(discordFetch).toHaveBeenCalledWith(
        webhookUrl,
        expect.objectContaining({ method: 'POST', signal: expect.any(AbortSignal) }),
      );
      const payload = JSON.parse(discordFetch.mock.calls[0][1].body);
      expect(payload.allowed_mentions).toEqual({ parse: [] });
      expect(payload.content).toContain('relay_operation_failed');
      expect(payload.content).toContain('Phase: database');
      expect(payload.content).not.toContain('private-user');
      expect(payload.content).not.toContain('private-password');
    } finally {
      logger.mockRestore();
      vi.unstubAllGlobals();
    }
  });

  it('keeps relay logging when Discord alerts are not configured', () => {
    const logger = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const discordFetch = vi.spyOn(globalThis, 'fetch');
    try {
      reportSecurityEvent('relay_operation_failed', 'publish', 500);
      expect(logger).toHaveBeenCalledOnce();
      expect(discordFetch).not.toHaveBeenCalled();
    } finally {
      logger.mockRestore();
      discordFetch.mockRestore();
    }
  });
});

describe('game creation notifications', () => {
  const webhookUrl = 'https://discord.com/api/webhooks/test/token';
  const state = {
    code: 'ABCD',
    players: { p1: { name: 'Host\n**@everyone**', email: 'private@example.com', ip: '203.0.113.1' } },
    movie: { title: 'Movie title' },
    genres: ['horror', 'comedy'],
    tropePool: ['A', 'B'],
    freeSpace: true,
    accountHosted: true,
    password: 'private-password',
  };
  const expiresAt = '2026-12-24T00:00:00.000Z';

  function configure(values = {}) {
    const secrets = {
      DISCORD_ALERT_WEBHOOK_URL: webhookUrl,
      ...values,
    };
    const tasks = [];
    vi.stubGlobal('Deno', { env: { get: (name) => secrets[name] } });
    vi.stubGlobal('EdgeRuntime', { waitUntil: (task) => tasks.push(task) });
    const discordFetch = vi.fn().mockResolvedValue({ ok: true, status: 204 });
    vi.stubGlobal('fetch', discordFetch);
    return { tasks, discordFetch };
  }

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('posts each created game with bounded, escaped details and no private authentication/network data', async () => {
    const { tasks, discordFetch } = configure();
    reportGameCreated(state, 'p1', expiresAt);
    reportGameCreated(state, 'p1', expiresAt);
    expect(tasks).toHaveLength(2);
    await Promise.all(tasks);

    expect(discordFetch).toHaveBeenCalledTimes(2);
    const payload = JSON.parse(discordFetch.mock.calls[0][1].body);
    expect(payload.allowed_mentions).toEqual({ parse: [] });
    expect(payload.content).toContain('Host: Host \\*\\*@everyone\\*\\*');
    expect(payload.content).toContain('Game code: ABCD');
    expect(payload.content).toContain('Movie: Movie title');
    expect(payload.content).toContain('Genres: horror, comedy');
    expect(payload.content).toContain('Unique tropes: 2 | Free center: Yes');
    expect(payload.content).toContain('Hosting: Account');
    expect(payload.content).toMatch(/Created \(UTC\): \d{4}-\d{2}-\d{2}T/);
    expect(payload.content).toContain(`Expires (UTC): ${expiresAt}`);
    expect(payload.content.length).toBeLessThanOrEqual(2000);
    expect(payload.content).not.toContain('private@example.com');
    expect(payload.content).not.toContain('203.0.113.1');
    expect(payload.content).not.toContain('private-password');
  });

  it.each([
    { SUPABASE_URL: 'http://127.0.0.1:54321' },
    { SUPABASE_URL: 'https://production.supabase.co' },
    { MOVIE_BINGO_ENVIRONMENT: 'development' },
    { MOVIE_BINGO_ENVIRONMENT: 'staging' },
  ])('notifies regardless of backend or environment configuration: %j', async (values) => {
    const { tasks, discordFetch } = configure(values);
    reportGameCreated(state, 'p1', expiresAt);
    expect(tasks).toHaveLength(1);
    await Promise.all(tasks);
    expect(discordFetch).toHaveBeenCalledOnce();
  });

  it('does not notify when the existing webhook is unconfigured', () => {
    const { tasks, discordFetch } = configure({ DISCORD_ALERT_WEBHOOK_URL: undefined });
    reportGameCreated(state, 'p1', expiresAt);
    expect(tasks).toHaveLength(0);
    expect(discordFetch).not.toHaveBeenCalled();
  });

  it.each([undefined, '123456789012345678'])(
    'routes new games independently of the trope thread: %s',
    async (threadId) => {
      const { tasks, discordFetch } = configure({
        DISCORD_GAME_THREAD_ID: threadId,
        DISCORD_TROPE_THREAD_ID: '223456789012345678',
      });
      reportGameCreated(state, 'p1', expiresAt);
      await Promise.all(tasks);
      expect(discordFetch).toHaveBeenCalledOnce();
      const destination = new URL(discordFetch.mock.calls[0][0]);
      expect(destination.searchParams.get('thread_id')).toBe(threadId || null);
    },
  );

  it.each(['not-a-thread', '123'])(
    'logs invalid game thread configuration without sending to the wrong destination: %s',
    (threadId) => {
      const { tasks, discordFetch } = configure({ DISCORD_GAME_THREAD_ID: threadId });
      const logger = vi.spyOn(console, 'error').mockImplementation(() => {});
      reportGameCreated(state, 'p1', expiresAt);
      expect(tasks).toHaveLength(0);
      expect(discordFetch).not.toHaveBeenCalled();
      expect(logger).toHaveBeenCalledWith(JSON.stringify({ event: 'relay_discord_game_configuration_invalid' }));
    },
  );

  it.each(['rejected', 'network'])(
    'logs delivery failures without rejecting the background task: %s',
    async (failure) => {
      const { tasks, discordFetch } = configure();
      const logger = vi.spyOn(console, 'error').mockImplementation(() => {});
      if (failure === 'network') discordFetch.mockRejectedValue(new Error('Private network details'));
      else discordFetch.mockResolvedValue({ ok: false, status: 429 });
      reportGameCreated({ ...state, accountHosted: false, movie: null }, 'p1', expiresAt);
      await Promise.all(tasks);
      expect(logger).toHaveBeenCalledWith(
        JSON.stringify({
          event: 'relay_discord_game_delivery_failed',
          ...(failure === 'rejected' && { status: 429 }),
        }),
      );
      const payload = JSON.parse(discordFetch.mock.calls[0][1].body);
      expect(payload.content).toContain('Hosting: Guest');
      expect(payload.content).toContain('Movie: Not selected');
    },
  );
});

describe('permanent trope recommendation delivery', () => {
  const details = {
    text: 'These are horror tropes:\nWeird noise (slasher) - footsteps in an empty hallway.',
    email: 'reply@example.com',
    playerName: 'Player **@everyone**',
    code: 'ABCD',
    submissionId: '12345678-1234-4123-8123-123456789012',
    part: 1,
  };
  const webhook = 'https://discord.com/api/webhooks/test/token';

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it.each([undefined, '123456789012345678'])(
    'uses the existing webhook with confirmed delivery and optional thread: %s',
    async (threadId) => {
      vi.stubGlobal('Deno', {
        env: {
          get: (name) => ({ DISCORD_ALERT_WEBHOOK_URL: webhook, DISCORD_TROPE_THREAD_ID: threadId })[name],
        },
      });
      const discordFetch = vi.fn().mockResolvedValue({ ok: true, status: 200 });
      vi.stubGlobal('fetch', discordFetch);
      await sendTropeRecommendation(details);
      const [url, options] = discordFetch.mock.calls[0];
      expect(new URL(url).searchParams.get('wait')).toBe('true');
      expect(new URL(url).searchParams.get('thread_id')).toBe(threadId || null);
      expect(options.signal).toBeInstanceOf(AbortSignal);
      const payload = JSON.parse(options.body);
      expect(payload.allowed_mentions).toEqual({ parse: [] });
      expect(payload.embeds).toEqual([{ description: details.text }]);
      expect(payload.content).toContain('Player: Player \\*\\*@everyone\\*\\* | Game: ABCD');
      expect(payload.content).toContain('Reply email: reply@example.com');
      expect(payload.content).toContain(`Submission: ${details.submissionId} | Part: 1`);
      expect(payload.content.length).toBeLessThanOrEqual(2000);
    },
  );

  it.each([undefined, 'https://example.com/webhook'])(
    'reports unavailable webhook configuration without sending elsewhere: %s',
    async (url) => {
      vi.stubGlobal('Deno', { env: { get: () => url } });
      const discordFetch = vi.fn();
      vi.stubGlobal('fetch', discordFetch);
      const logger = vi.spyOn(console, 'error').mockImplementation(() => {});
      await expect(sendTropeRecommendation(details)).rejects.toMatchObject({ status: 503 });
      expect(discordFetch).not.toHaveBeenCalled();
      expect(logger).toHaveBeenCalledWith(JSON.stringify({ event: 'relay_discord_trope_configuration_invalid' }));
    },
  );

  it('rejects an invalid configured thread rather than posting recommendations to diagnostics', async () => {
    vi.stubGlobal('Deno', {
      env: {
        get: (name) => ({ DISCORD_ALERT_WEBHOOK_URL: webhook, DISCORD_TROPE_THREAD_ID: 'not-a-thread' })[name],
      },
    });
    const discordFetch = vi.fn();
    vi.stubGlobal('fetch', discordFetch);
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await expect(sendTropeRecommendation(details)).rejects.toMatchObject({ status: 503 });
    expect(discordFetch).not.toHaveBeenCalled();
  });

  it.each([429, 500, 'network'])(
    'surfaces Discord delivery failures rather than claiming success: %s',
    async (status) => {
      vi.stubGlobal('Deno', { env: { get: (name) => (name === 'DISCORD_ALERT_WEBHOOK_URL' ? webhook : undefined) } });
      const discordFetch = vi.fn();
      if (status === 'network') discordFetch.mockRejectedValue(new Error('Private network details'));
      else discordFetch.mockResolvedValue({ ok: false, status });
      vi.stubGlobal('fetch', discordFetch);
      const logger = vi.spyOn(console, 'error').mockImplementation(() => {});
      await expect(sendTropeRecommendation(details)).rejects.toThrow(
        status === 'network'
          ? 'Could not confirm Discord delivery'
          : status === 429
            ? 'too quickly'
            : 'could not accept',
      );
      expect(logger).toHaveBeenCalledWith(
        JSON.stringify({ event: 'relay_discord_trope_delivery_failed', ...(status !== 'network' && { status }) }),
      );
    },
  );
});
