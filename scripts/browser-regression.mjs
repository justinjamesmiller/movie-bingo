import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { createServer } from 'vite';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { getLatestPlayerAwards, getPlayerAwards } from '../src/utils/superlatives.js';
import { readRelayPayload, validateRelayPayload, RelayPayloadError } from '../supabase/functions/game-relay/payload.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const output = process.env.BROWSER_TEST_OUTPUT || root + '/test-results/browser';
mkdirSync(output, { recursive: true });
const report = {
  mode: 'Ten real Chromium contexts; isolated fake Supabase backend; no production access',
  checks: [],
  errors: [],
};
const sdk = `
const channels = new Map();
const identity = localStorage.getItem('bingo-test-identity') || crypto.randomUUID();
localStorage.setItem('bingo-test-identity', identity);
const pageKey = crypto.randomUUID();
let stream;
async function rpc(operation, values = {}) {
  const response = await fetch('/__ten/rpc', { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identity, pageKey, operation, ...values }) });
  return response.json();
}
function connectStream() {
  if (!stream) stream = new Promise((resolve, reject) => {
    const events = new EventSource('/__ten/events?identity=' + identity + '&pageKey=' + pageKey);
    events.onopen = () => resolve(events);
    events.onerror = () => reject(new Error('Local test event stream failed'));
    events.onmessage = ({ data }) => {
      const event = JSON.parse(data);
      const channel = channels.get(event.channelId);
      if (!channel) return;
      if (event.presence) channel.presence = event.presence;
      for (const handler of channel.handlers[event.kind] || []) handler(event.payload);
    };
  });
  return stream;
}
export function createClient() {
  const authListeners = new Set();
  async function authOperation(operation, values) {
    const result = await rpc(operation, values);
    const session = await rpc('session');
    for (const callback of authListeners) callback(operation === 'sign-out' ? 'SIGNED_OUT' : 'SIGNED_IN', session.data.session);
    return result;
  }
  return {
    auth: {
      getSession: () => rpc('session'), signInAnonymously: () => authOperation('sign-in'),
      signInWithOtp: (values) => rpc('account-request', values),
      verifyOtp: (values) => authOperation('account-verify', values), signOut: () => authOperation('sign-out'),
      onAuthStateChange(callback) { authListeners.add(callback); return { data: { subscription: { unsubscribe: () => authListeners.delete(callback) } } }; },
    },
    functions: { invoke: (name, { body }) => rpc('invoke', { name, body }) },
    channel(name, config) {
      const channel = { id: crypto.randomUUID(), state: 'closed', name, config, handlers: {}, presence: {},
        on(type, filter, callback) {
          const kind = type === 'broadcast' ? 'broadcast' : filter.event;
          (this.handlers[kind] ||= []).push(callback);
          return this;
        },
        subscribe(callback) {
          channels.set(this.id, this);
          connectStream().then(() => rpc('subscribe', { channelId: this.id, name, config })).then((result) => {
            this.state = result.status === 'SUBSCRIBED' ? 'joined' : 'closed';
            this.presence = result.presence || {};
            callback(result.status);
          }).catch((error) => callback('CHANNEL_ERROR', error));
          return this;
        },
        track() {},
        presenceState() { return this.presence; },
        send() { return Promise.resolve('error'); },
      };
      return channel;
    },
    getChannels() {
      return [...channels.values()];
    },
    removeChannel(channel) {
      channel.state = 'closed';
      channels.delete(channel.id);
      return rpc('remove', { channelId: channel.id });
    },
  };
}
`;

const identities = new Map();
const streams = new Map();
const subscriptions = new Map();
let fake;
function send(identity, event) {
  for (const response of streams.get(identity) || []) response.write('data: ' + JSON.stringify(event) + '\n\n');
}
const server = await createServer({
  root,
  configFile: false,
  envDir: false,
  server: {
    host: '127.0.0.1',
    port: 0,
    watch: { ignored: ['**/coverage/**', '**/dist/**', '**/test-results/**'] },
  },
  cacheDir: root + '/node_modules/.vite-browser-regression',
  optimizeDeps: { exclude: ['@supabase/supabase-js'] },
  ssr: { noExternal: ['@supabase/supabase-js'] },
  define: {
    'import.meta.env.VITE_SUPABASE_URL': JSON.stringify('http://local.test'),
    'import.meta.env.VITE_SUPABASE_ANON_KEY': JSON.stringify('local-test'),
  },
  plugins: [
    {
      name: 'ten-player-test-backend',
      enforce: 'pre',
      resolveId(id) {
        if (id === '@supabase/supabase-js') return '\0ten-player-sdk';
      },
      load(id, options) {
        if (id === '\0ten-player-sdk')
          return options?.ssr ? "export { createClient } from '/src/test/fakeSupabase.js';" : sdk;
      },
      configureServer(vite) {
        vite.middlewares.use(async (request, response, next) => {
          if (!request.url.startsWith('/__ten/')) return next();
          const url = new URL(request.url, 'http://localhost');
          if (url.pathname === '/__ten/events') {
            const identity = url.searchParams.get('identity');
            const pageKey = url.searchParams.get('pageKey');
            response.writeHead(200, {
              'Content-Type': 'text/event-stream',
              'Cache-Control': 'no-cache',
              Connection: 'keep-alive',
            });
            response.write(': connected\n\n');
            if (!streams.has(identity)) streams.set(identity, new Set());
            streams.get(identity).add(response);
            response.on('close', () => {
              streams.get(identity)?.delete(response);
              for (const [id, subscription] of subscriptions) {
                if (subscription.pageKey !== pageKey) continue;
                subscription.client.removeChannel(subscription.channel);
                subscriptions.delete(id);
              }
            });
            return;
          }
          try {
            let raw = '';
            for await (const chunk of request) raw += chunk;
            const body = JSON.parse(raw);
            if (!identities.has(body.identity)) identities.set(body.identity, fake.createClient());
            const client = identities.get(body.identity);
            let result;
            if (body.operation === 'session') result = await client.auth.getSession();
            else if (body.operation === 'sign-in') result = await client.auth.signInAnonymously();
            else if (body.operation === 'account-request')
              result =
                body.email === 'mail-offline@example.com'
                  ? { data: {}, error: { message: 'Email delivery is unavailable.' } }
                  : { data: { user: null, session: null }, error: null };
            else if (body.operation === 'account-verify')
              result = await client.auth.verifyOtp({ email: body.email, token: body.token, type: body.type });
            else if (body.operation === 'sign-out') result = await client.auth.signOut();
            else if (body.operation === 'view') {
              const entry = [...subscriptions.values()].find(
                (subscription) => subscription.client === client && subscription.channel.state === 'joined',
              );
              if (!entry) throw new Error('No active browser subscription');
              result = await client.functions.invoke('game-relay', {
                body: {
                  operation: 'join',
                  code: entry.channel.name.slice('bingo-'.length),
                  requestedPlayerId: entry.channel.presenceKey,
                  newSeat: false,
                },
              });
            } else if (body.operation === 'invoke') {
              if (body.name === 'movie-lookup') {
                const movie = {
                  title: 'Local Test Film',
                  year: '2026',
                  type: 'movie',
                  imdbID: 'tt9999999',
                  poster: null,
                  director: 'Test Director',
                  actors: 'Test Cast',
                  genres: ['horror'],
                  unmapped: [],
                };
                result = { data: body.body.mode === 'search' ? { results: [movie] } : { movie }, error: null };
              } else {
                const parsed = await readRelayPayload(
                  new Request('http://local.test/game-relay', { method: 'POST', body: JSON.stringify(body.body) }),
                );
                const validated = validateRelayPayload(parsed);
                result = await client.functions.invoke(body.name, { body: validated });
              }
            } else if (body.operation === 'subscribe') {
              const channel = client.channel(body.name, body.config);
              subscriptions.set(body.channelId, { client, channel, pageKey: body.pageKey });
              channel.on('broadcast', { event: 'msg' }, (payload) =>
                send(body.identity, {
                  channelId: body.channelId,
                  kind: 'broadcast',
                  payload,
                  presence: channel.presenceState(),
                }),
              );
              channel.on('presence', { event: 'leave' }, (payload) =>
                send(body.identity, {
                  channelId: body.channelId,
                  kind: 'leave',
                  payload,
                  presence: channel.presenceState(),
                }),
              );
              result = await new Promise((resolve) =>
                channel.subscribe((status) => resolve({ status, presence: channel.presenceState() })),
              );
            } else if (body.operation === 'remove') {
              const entry = subscriptions.get(body.channelId);
              if (entry) entry.client.removeChannel(entry.channel);
              subscriptions.delete(body.channelId);
              result = { ok: true };
            } else if (body.operation === 'age') {
              fake.setFakePlayerLastSeen(body.code, body.playerId, Date.now() - 120_001);
              result = { ok: true };
            } else throw new Error('Unsupported test request');
            response.writeHead(200, { 'Content-Type': 'application/json' });
            response.end(JSON.stringify(result));
          } catch (error) {
            if (error instanceof RelayPayloadError) {
              report.payloadErrors ||= [];
              report.payloadErrors.push(error.message);
            }
            response.writeHead(500, { 'Content-Type': 'application/json' });
            response.end(JSON.stringify({ error: { message: error.message } }));
          }
        });
      },
    },
  ],
});
fake = await server.ssrLoadModule('/src/test/fakeSupabase.js');
await server.listen();
const base = 'http://127.0.0.1:' + server.httpServer.address().port;
const browser = await chromium.launch({ headless: true });
const pages = [];
async function check(name, operation) {
  await operation();
  report.checks.push({ name, outcome: 'PASS' });
  console.log('PASS ' + name);
}
async function menu(page, name, section) {
  if (!(await page.locator('.game-menu-panel').isVisible()))
    await page.getByRole('button', { name: 'Menu', exact: true }).click();
  const panel = page.locator('.game-menu-panel');
  if (section) {
    const advanced = panel.locator('.menu-expander');
    if ((await advanced.getAttribute('aria-expanded')) !== 'true') await advanced.click();
    const group = panel.locator('.menu-section-toggle').filter({ hasText: section });
    if ((await group.getAttribute('aria-expanded')) !== 'true') await group.click();
  }
  await panel.getByRole('button', { name, exact: true }).click();
  if (!/Board Focus|tutorial|Resume Game|Copy Invite/i.test(String(name))) await waitForTool(page);
}
async function waitForTool(page) {
  await page.locator('.modal').last().waitFor({ state: 'visible' });
  await page.locator('.modal [role="status"]').filter({ hasText: 'Loading...' }).waitFor({ state: 'hidden' });
}
async function closeModal(page) {
  const close = page
    .locator('.modal')
    .last()
    .getByRole('button', { name: /^(Close|Close recap|Cancel|Never mind|Back to game|Done|Not now)$/i })
    .last();
  await close.click();
}
async function waitForGame(page) {
  await page.waitForFunction(
    () =>
      document.querySelector('.hamburger-btn') ||
      [...document.querySelectorAll('.modal h3')].some((heading) => heading.textContent === 'Something Went Wrong'),
    null,
    { timeout: 30_000 },
  );
  const error = page.getByRole('heading', { name: 'Something Went Wrong', exact: true });
  if (await error.isVisible()) throw new Error('Game startup failed: ' + (await error.locator('..').innerText()));
  await page.getByRole('button', { name: 'Menu', exact: true }).waitFor();
}
async function startGame(page) {
  await page.getByRole('button', { name: 'Start Game', exact: true }).click();
  await page.getByRole('button', { name: 'Yes, start the game', exact: true }).click();
}
async function signInHost(page, email) {
  await page.getByLabel('Host account email').fill(email);
  await page.getByRole('button', { name: 'Email me a sign-in link or code' }).click();
  await page.getByLabel('Email sign-in code').fill('123456');
  await page.getByRole('button', { name: 'Sign in with code', exact: true }).click();
  await page.getByText(`Signed in as ${email}`, { exact: true }).waitFor();
  await page.getByRole('button', { name: 'Host Game', exact: true }).waitFor();
}
async function state(page) {
  return page.evaluate(async () => {
    const response = await fetch('/__ten/rpc', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identity: localStorage.getItem('bingo-test-identity'), operation: 'view' }),
    });
    return (await response.json()).data.state;
  });
}
async function feature(name, operation) {
  try {
    await check(name, operation);
  } catch (error) {
    report.checks.push({ name, outcome: 'FAIL', error: error.message });
    console.error('FAIL ' + name + ': ' + error.message.split('\n')[0]);
    for (const page of pages.filter((entry) => !entry.isClosed())) {
      if (await page.locator('.game-menu-overlay').isVisible())
        await page.locator('.game-menu-overlay').dispatchEvent('click');
      for (let count = 0; count < 3 && (await page.locator('.modal').last().isVisible()); count++)
        await closeModal(page).catch(() => {});
      if (await page.getByRole('button', { name: /Unfocus/ }).isVisible())
        await page.getByRole('button', { name: /Unfocus/ }).click();
    }
  }
}
try {
  for (let index = 0; index < 10; index++) {
    const context = await browser.newContext({ viewport: { width: index % 2 ? 390 : 1280, height: 900 } });
    await context.addInitScript(() => {
      localStorage.setItem('bingo-tutorial-enabled', 'false');
      localStorage.setItem('bingo-sound-muted', 'true');
    });
    await context.route('https://query.wikidata.org/**', (route) =>
      route.fulfill({ json: { results: { bindings: [] } } }),
    );
    const page = await context.newPage();
    page.setDefaultTimeout(process.env.CI ? 30_000 : 10_000);
    page.setDefaultNavigationTimeout(process.env.CI ? 60_000 : 30_000);
    if (Number(process.env.BROWSER_CPU_THROTTLE) > 1 && index < 2) {
      const session = await context.newCDPSession(page);
      await session.send('Emulation.setCPUThrottlingRate', { rate: Number(process.env.BROWSER_CPU_THROTTLE) });
    }
    page.on('pageerror', (error) => report.errors.push(error.message));
    pages.push(page);
  }
  await Promise.all(pages.map((page) => page.goto(base, { waitUntil: 'domcontentloaded' })));
  await check('landing screens do not load the multiplayer engine or trope catalogue before game setup', async () => {
    for (const page of pages) {
      await page.getByRole('button', { name: 'Host Game', exact: true }).waitFor();
      const prematureLoads = await page.evaluate(() =>
        performance
          .getEntriesByType('resource')
          .map((entry) => entry.name)
          .filter((name) =>
            /\/src\/(?:net\/relay|data\/(?:tropes|expandedGenres|sharedTropes|holidayContent))\.js(?:\?|$)/.test(name),
          ),
      );
      assert.deepEqual(prematureLoads, []);
    }
  });
  await check('focusing game setup warms the engine without creating a game', async () => {
    await pages[0].getByPlaceholder('e.g. Ashley').focus();
    await pages[0].waitForFunction(() =>
      performance.getEntriesByType('resource').some((entry) => /\/src\/net\/relay\.js(?:\?|$)/.test(entry.name)),
    );
    assert.equal(await pages[0].getByRole('button', { name: 'Host Game', exact: true }).isEnabled(), true);
    assert.equal(await pages[0].locator('.hamburger-btn').count(), 0);
  });
  await check('optional presets load on demand and still add and remove custom tropes', async () => {
    const page = pages[1];
    await page.getByRole('button', { name: 'Advanced Host Setup', exact: true }).click();
    await page.getByText('Optional trope presets', { exact: true }).click();
    const preset = page.getByRole('checkbox', { name: 'Product placement', exact: true });
    await preset.check();
    await page.getByRole('button', { name: 'Remove Product placement', exact: true }).waitFor();
    await preset.uncheck();
    assert.equal(await page.getByRole('button', { name: 'Remove Product placement', exact: true }).count(), 0);
    await page.getByRole('button', { name: 'Use Simple Host Setup', exact: true }).click();
  });
  await check('an optional preset download failure is visible and does not block custom trope editing', async () => {
    const page = pages[2];
    const pattern = '**/src/data/sharedTropes.js*';
    await page.route(pattern, (route) => route.abort());
    try {
      await page.getByRole('button', { name: 'Advanced Host Setup', exact: true }).click();
      await page.getByText('Optional trope presets', { exact: true }).click();
      await page.getByRole('alert').filter({ hasText: 'Could not load optional presets.' }).waitFor();
      await page.getByLabel('Add your own custom trope(s) (optional)').fill('Custom performance fallback');
      await page.getByRole('button', { name: 'Add', exact: true }).click();
      await page.getByRole('button', { name: 'Remove Custom performance fallback', exact: true }).waitFor();
      assert.equal(await page.getByRole('button', { name: 'Host Game', exact: true }).isEnabled(), true);
    } finally {
      await page.unroute(pattern);
      await page.reload({ waitUntil: 'domcontentloaded' });
    }
  });
  const freshPage = async (page) => {
    await page.evaluate(() => {
      sessionStorage.clear();
      localStorage.clear();
    });
    await page.reload({ waitUntil: 'domcontentloaded' });
  };
  const firstPlayer = pages[0];
  const secondPlayer = pages[1];
  await check('email codes sign in inside desktop and mobile pages, with failed-code retry after reload', async () => {
    for (const [index, page] of [firstPlayer, secondPlayer].entries()) {
      const email = `code-host-${index}@example.com`;
      await page.getByLabel('Host account email').fill(email);
      await page.getByRole('button', { name: 'Email me a sign-in link or code' }).click();
      await page.getByRole('status').filter({ hasText: 'an email has been sent' }).waitFor();
      assert.equal(await page.getByText(`Signed in as ${email}`, { exact: true }).count(), 0);
      await page.reload({ waitUntil: 'domcontentloaded' });
      await page.getByLabel('Host account email').fill(email);
      await page.getByLabel('Email sign-in code').fill('000000');
      await page.getByRole('button', { name: 'Sign in with code', exact: true }).click();
      await page.getByRole('alert').filter({ hasText: 'Invalid or expired sign-in code.' }).waitFor();
      assert.equal(await page.getByLabel('Email sign-in code').inputValue(), '000000');
      await page.getByLabel('Email sign-in code').fill('123456');
      await page.getByRole('button', { name: 'Sign in with code', exact: true }).click();
      await page.getByText(`Signed in as ${email}`, { exact: true }).waitFor();
      assert.equal(await page.getByLabel('Host recovery password (optional)').count(), 0);
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      await freshPage(page);
    }
  });
  await check('solo Submit accepts immediately', async () => {
    await firstPlayer.getByLabel('Host account email').fill('mail-offline@example.com');
    await firstPlayer.getByRole('button', { name: 'Email me a sign-in link or code' }).click();
    await firstPlayer.getByRole('alert').filter({ hasText: 'Email delivery is unavailable.' }).waitFor();
    await firstPlayer.getByLabel('Host recovery password (optional)').fill('fallback-password');
    await firstPlayer.getByPlaceholder('e.g. Ashley').fill('Solo regression');
    await firstPlayer.getByLabel('Game difficulty').selectOption('25');
    await firstPlayer.getByRole('button', { name: 'Host Game', exact: true }).click();
    await startGame(firstPlayer);
    await firstPlayer.locator('.reaction-bar').waitFor();
    const text = await firstPlayer.locator('.bingo-cell').first().innerText();
    await firstPlayer.locator('.bingo-cell').first().click();
    await firstPlayer
      .locator('.modal')
      .getByRole('button', { name: /Submit/ })
      .click();
    await firstPlayer.locator('.bingo-cell.marked').first().waitFor();
    const saved = await state(firstPlayer);
    assert.equal(saved.tropePool.length, 25);
    assert(saved.acceptedTropes.includes(text));
    assert.equal(saved.pendingClaim, null);
  });
  await freshPage(firstPlayer);
  await check('proposer auto-approves; the other player resolves the claim', async () => {
    await signInHost(firstPlayer, 'two-player-host@example.com');
    await firstPlayer.getByPlaceholder('e.g. Ashley').fill('Two-player host');
    await firstPlayer.getByRole('button', { name: 'Host Game', exact: true }).click();
    await firstPlayer.getByRole('button', { name: 'Start Game', exact: true }).waitFor();
    const saved = await firstPlayer.evaluate(() => JSON.parse(sessionStorage.getItem('movie-bingo-session')));
    await secondPlayer.getByPlaceholder('e.g. Sidney').fill('Two-player guest');
    await secondPlayer.getByPlaceholder('ABCD').fill(saved.code);
    await secondPlayer.getByRole('button', { name: 'Join Game', exact: true }).click();
    await secondPlayer.getByRole('button', { name: 'Menu', exact: true }).waitFor();
    const lobbyBefore = await state(firstPlayer);
    await menu(secondPlayer, '📝 Submit Custom Trope', 'My Tools');
    await secondPlayer.getByLabel('Trope description').fill('Browser lobby custom trope');
    await secondPlayer.getByRole('button', { name: 'Submit for approval', exact: true }).click();
    await firstPlayer
      .getByText('Approval adds this trope to the game pool unmarked; existing boards do not change.')
      .waitFor();
    await firstPlayer.getByRole('button', { name: /Agree, add it/ }).click();
    await secondPlayer.locator('.modal').waitFor({ state: 'hidden' });
    const lobbyAfter = await state(firstPlayer);
    assert(lobbyAfter.tropePool.includes('Browser lobby custom trope'));
    assert(!lobbyAfter.acceptedTropes.includes('Browser lobby custom trope'));
    for (const id of Object.keys(lobbyBefore.players))
      assert.deepEqual(lobbyAfter.players[id].board, lobbyBefore.players[id].board);
    report.checks.push({ name: 'players vote on an unmarked custom trope addition in the lobby', outcome: 'PASS' });

    await secondPlayer.locator('.bingo-cell').first().click();
    await secondPlayer.getByRole('button', { name: /Wager this trope/ }).click();
    await secondPlayer.getByRole('button', { name: "I'm ready" }).click();
    await menu(secondPlayer, '🔀 Swap My Whole Board', 'My Tools');
    assert((await secondPlayer.locator('.modal').innerText()).includes('ready status will be cleared'));
    await secondPlayer.getByRole('button', { name: /Ask the group/ }).click();
    await firstPlayer.getByRole('button', { name: /Agree, deal a new board/ }).click();
    await secondPlayer.locator('.modal').waitFor({ state: 'hidden' });
    const swapped = await state(firstPlayer);
    const guestId = await secondPlayer.evaluate(() => JSON.parse(sessionStorage.getItem('movie-bingo-session')).myId);
    assert.equal(swapped.players[guestId].ready, false);
    assert.deepEqual(swapped.players[guestId].wagered, []);
    await menu(firstPlayer, '📜 Activity Feed', 'Explore & Stats');
    assert((await firstPlayer.locator('.modal').innerText()).includes('was dealt a fresh board'));
    await closeModal(firstPlayer);
    report.checks.push({ name: 'lobby board swap resets readiness and appears in activity feed', outcome: 'PASS' });

    await startGame(firstPlayer);
    await secondPlayer.locator('.reaction-bar').waitFor();
    const beforeUnmarked = await state(firstPlayer);
    await menu(secondPlayer, '📝 Submit Custom Trope', 'My Tools');
    await secondPlayer.getByLabel('Trope description').fill('Browser in-game unmarked trope');
    await secondPlayer.getByRole('checkbox', { name: 'Add without claiming it happened' }).check();
    await secondPlayer.getByRole('button', { name: 'Submit for approval', exact: true }).click();
    await firstPlayer
      .getByText('Approval adds this trope to the game pool unmarked; existing boards do not change.')
      .waitFor();
    await firstPlayer.getByRole('button', { name: /Agree, add it/ }).click();
    await secondPlayer.locator('.modal').waitFor({ state: 'hidden' });
    const afterUnmarked = await state(firstPlayer);
    assert(afterUnmarked.tropePool.includes('Browser in-game unmarked trope'));
    assert(!afterUnmarked.acceptedTropes.includes('Browser in-game unmarked trope'));
    for (const id of Object.keys(beforeUnmarked.players)) {
      assert.deepEqual(afterUnmarked.players[id].board, beforeUnmarked.players[id].board);
      assert.deepEqual(afterUnmarked.players[id].marked, beforeUnmarked.players[id].marked);
    }
    report.checks.push({ name: 'players add an unmarked trope during a game', outcome: 'PASS' });
    for (const [proposer, voter] of [
      [firstPlayer, secondPlayer],
      [secondPlayer, firstPlayer],
    ]) {
      const accepted = (await state(firstPlayer)).acceptedTropes;
      const cells = proposer.locator('.bingo-cell');
      let chosen = 0;
      while (accepted.includes(await cells.nth(chosen).innerText())) chosen += 1;
      const text = await cells.nth(chosen).innerText();
      await cells.nth(chosen).click();
      await proposer.getByRole('button', { name: /Submit to the group/ }).click();
      await voter.getByRole('button', { name: /Agree, it happened/ }).waitFor();
      for (const page of [proposer, voter]) {
        const advanced = page.getByRole('button', { name: 'Advanced options', exact: true });
        assert.equal(await advanced.getAttribute('aria-expanded'), 'false');
        assert.equal(await page.getByRole('button', { name: 'Queue another trope', exact: true }).count(), 0);
        assert.equal(await page.getByRole('button', { name: 'View waiting proposals', exact: true }).count(), 0);
        const label = page === firstPlayer ? 'desktop' : 'mobile';
        await page.screenshot({ path: output + '/' + label + '-proposal-simple.png', fullPage: true });
        await advanced.click();
        assert.equal(await advanced.count(), 0);
        await page.getByRole('button', { name: 'Queue another trope', exact: true }).waitFor();
        await page.getByRole('button', { name: 'View waiting proposals', exact: true }).waitFor();
        await page.screenshot({ path: output + '/' + label + '-proposal-advanced.png', fullPage: true });
        assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
        assert.equal(await page.getByRole('button', { name: 'Queue another trope', exact: true }).count(), 1);
      }
      const pending = (await state(firstPlayer)).pendingClaim;
      const identity = await proposer.evaluate(() => JSON.parse(sessionStorage.getItem('movie-bingo-session')).myId);
      assert.deepEqual(pending.votes, { [identity]: true });
      assert.equal(pending.totalPlayers, 2);
      await voter.getByRole('button', { name: /Agree, it happened/ }).click();
      await proposer.locator('.modal').waitFor({ state: 'hidden' });
      await voter.locator('.modal').waitFor({ state: 'hidden' });
      assert((await state(firstPlayer)).acceptedTropes.includes(text));
    }
  });
  await freshPage(firstPlayer);
  await freshPage(secondPlayer);
  const host = pages[0];
  await check(
    'guest hosting remains available and optional account sign-in removes the recovery password',
    async () => {
      assert(await host.getByRole('button', { name: 'Host Game', exact: true }).isEnabled());
      assert(await host.getByRole('button', { name: 'Join Game', exact: true }).isEnabled());
      await signInHost(host, 'browser-host@example.com');
      assert(await host.getByRole('button', { name: 'Host Game', exact: true }).isEnabled());
      assert.equal(await host.getByLabel('Host recovery password (optional)').count(), 0);
    },
  );
  await host.getByPlaceholder('e.g. Ashley').fill('Browser 1');
  await host.getByLabel('Manual title', { exact: true }).fill('Ten-player screening');
  await host.getByRole('button', { name: 'Use manual title' }).click();
  await host.getByRole('button', { name: 'Host Game', exact: true }).click();
  await waitForGame(host);
  const session = await host.evaluate(() => JSON.parse(sessionStorage.getItem('movie-bingo-session')));
  await check(
    'an account can list and resume its host game in another browser context without a password',
    async () => {
      const context = await browser.newContext({ viewport: { width: 390, height: 900 } });
      try {
        const returning = await context.newPage();
        await returning.addInitScript(() => {
          localStorage.setItem('bingo-tutorial-enabled', 'false');
          localStorage.setItem('bingo-sound-muted', 'true');
        });
        await returning.goto(base, { waitUntil: 'domcontentloaded' });
        await signInHost(returning, 'browser-host@example.com');
        await returning.getByRole('button', { name: `Resume ${session.code}`, exact: true }).click();
        await waitForGame(returning);
        const saved = await returning.evaluate(() => JSON.parse(sessionStorage.getItem('movie-bingo-session')));
        assert.equal(saved.myId, session.myId);
        assert.equal(saved.code, session.code);
        assert.equal(await returning.locator('.bingo-cell').count(), 25);
        assert((await state(returning)).accountHosted);
      } finally {
        await context.close();
      }
    },
  );
  await check('ten concurrent browser players join one game', async () => {
    await Promise.all(
      pages.slice(1).map(async (page, index) => {
        await page.getByPlaceholder('e.g. Sidney').fill('Browser ' + (index + 2));
        await page.getByPlaceholder('ABCD').fill(session.code);
        await page.getByRole('button', { name: 'Join Game', exact: true }).click();
        await waitForGame(page);
      }),
    );
    for (const page of pages) await page.getByText('Browser 10', { exact: false }).first().waitFor();
    const counts = await Promise.all(pages.map((page) => page.locator('.player-row').count()));
    assert(
      counts.every((count) => count === 10),
      JSON.stringify(counts),
    );
  });
  await check('ten boards and mobile/desktop layouts render without overflow', async () => {
    for (const page of pages) {
      assert.equal(await page.locator('.bingo-cell').count(), 25);
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    }
    await pages[0].screenshot({ path: output + '/desktop-ten-players.png', fullPage: true });
    await pages[1].screenshot({ path: output + '/mobile-ten-players.png', fullPage: true });
  });
  await check('problem reports open and send without altering gameplay on desktop and mobile', async () => {
    const before = await state(pages[0]);
    for (const page of pages.slice(0, 2)) {
      await page.getByRole('button', { name: 'Report a problem', exact: true }).click();
      await page.getByText('Details included', { exact: true }).click();
      assert((await page.locator('.problem-details pre').innerText()).includes('Game: lobby'));
      await page.getByLabel('What happened?').fill('Local simulated report; no Discord contact.');
      await page.getByRole('button', { name: 'Send report', exact: true }).click();
      await page.getByText('Report sent. Thank you!', { exact: true }).waitFor();
      await page.getByRole('button', { name: 'Close', exact: true }).click();
    }
    const after = await state(pages[0]);
    assert.deepEqual(after.players, before.players);
    assert.deepEqual(after.acceptedTropes, before.acceptedTropes);
  });
  await check(
    'player board modal supports read-only switching and navigation on desktop and narrow mobile',
    async () => {
      for (const page of pages.slice(0, 2)) {
        if (page === pages[1]) await page.setViewportSize({ width: 320, height: 640 });
        // Page 0 is the host (player management); page 1 opens its own player options.
        await page
          .locator('.players-list > li')
          .filter({ hasText: 'Browser 2' })
          .locator('.player-row .player-profile-button')
          .click();
        await page.getByRole('button', { name: 'View Board', exact: true }).click();
        const modal = page.getByRole('dialog', { name: 'Player boards' });
        await modal.getByRole('heading', { name: /Browser 2's board/ }).waitFor();
        assert.equal(await modal.locator('.bingo-cell').count(), 25);
        assert.equal(await modal.getByRole('button', { name: /Board space/ }).count(), 0);
        const selector = modal.getByLabel('Player', { exact: true });
        const selectedId = await selector.inputValue();
        const seats = await selector
          .locator('option')
          .evaluateAll((options) => options.map((option) => ({ id: option.value, name: option.textContent })));
        const position = seats.findIndex((seat) => seat.id === selectedId);
        const next = seats[(position + 1) % seats.length];
        await modal.getByRole('button', { name: 'Next player board' }).click();
        await modal.getByRole('heading', { name: `${next.name}'s board`, exact: true }).waitFor();
        assert.equal(await selector.inputValue(), next.id);
        await modal.getByRole('button', { name: 'Previous player board' }).click();
        await modal.getByRole('heading', { name: /Browser 2's board/ }).waitFor();
        assert.equal(await selector.inputValue(), selectedId);
        await selector.selectOption(session.myId);
        await modal.getByRole('heading', { name: /Browser 1's board/ }).waitFor();
        assert(await modal.evaluate((element) => element.scrollWidth <= element.clientWidth));
        assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
        await modal.getByRole('button', { name: 'Close', exact: true }).click();
        if (page === pages[1]) await page.setViewportSize({ width: 390, height: 900 });
      }
    },
  );
  await check('modal keyboard focus wraps, stays inside, and returns to its opener after Escape', async () => {
    const opener = host
      .locator('.players-list > li')
      .filter({ hasText: 'Browser 2' })
      .locator('.player-row .player-profile-button');
    await opener.click();
    await host.getByRole('button', { name: 'View Board', exact: true }).click();
    const modal = host.getByRole('dialog', { name: 'Player boards' });
    await modal.waitFor();
    assert(await modal.evaluate((element) => element === document.activeElement));
    await host.keyboard.press('Shift+Tab');
    assert(
      await modal
        .getByRole('button', { name: 'Close', exact: true })
        .evaluate((element) => element === document.activeElement),
    );
    await host.keyboard.press('Tab');
    assert(await modal.getByLabel('Player', { exact: true }).evaluate((element) => element === document.activeElement));
    await host.getByRole('button', { name: 'Menu', exact: true }).evaluate((element) => element.focus());
    assert(await modal.evaluate((element) => element === document.activeElement));
    await host.keyboard.press('Escape');
    await modal.waitFor({ state: 'hidden' });
    // The window that held View Board has closed, so focus falls back to the menu.
    assert(
      await host
        .getByRole('button', { name: 'Menu', exact: true })
        .evaluate((element) => element === document.activeElement),
    );
  });
  await check('any player can send bulk permanent trope recommendations privately on desktop and mobile', async () => {
    for (const page of pages.slice(0, 2)) {
      const before = await state(page);
      await menu(page, 'Recommend Permanent Tropes');
      const modal = page.getByRole('dialog', { name: 'Recommend Permanent Tropes' });
      await modal
        .getByLabel('Your trope recommendations')
        .fill(
          'These are horror tropes: weird sound, person disappears.\n' +
            'Weird sound (slasher or general horror): footsteps in an empty hallway.\n' +
            'More suggestions: '.repeat(300),
        );
      if (page === pages[1]) await modal.getByLabel('Reply email (optional)').fill('reply@example.com');
      assert(await modal.evaluate((element) => element.scrollWidth <= element.clientWidth));
      await modal.getByRole('button', { name: 'Send recommendations' }).click();
      await modal.getByText('Recommendations sent for review. Thank you!', { exact: true }).waitFor();
      assert.equal(await modal.getByLabel('Your trope recommendations').inputValue(), '');
      await modal.getByRole('button', { name: 'Close', exact: true }).click();
      const after = await state(page);
      assert.deepEqual(after.players, before.players);
      assert.deepEqual(after.tropePool, before.tropePool);
      assert.deepEqual(after.acceptedTropes, before.acceptedTropes);
      assert(!after.pendingClaim);
      assert(!JSON.stringify(after).includes('reply@example.com'));
    }
  });
  await check('wagers work by default with inline help on desktop and mobile', async () => {
    for (const page of pages.slice(0, 2)) {
      const mobile = page === pages[1];
      if (mobile) {
        await menu(page, 'Accessibility', 'My Tools');
        await closeModal(page);
        await page.getByRole('button', { name: 'Menu', exact: true }).click();
        await page.getByRole('checkbox', { name: 'Light mode' }).check();
        await page.locator('.game-menu-overlay').click({ position: { x: 1, y: 1 } });
      }
      assert.equal(await page.getByRole('button', { name: /Optional Wagers|Choose Wagers/ }).count(), 0);
      const cell = page.locator('.bingo-cell:not(.free-space)').first();
      await cell.click();
      await page.getByRole('region', { name: 'Definition', exact: true }).waitFor();
      await page.getByRole('region', { name: 'Example', exact: true }).waitFor();
      await page.locator('.trope-info-modal').screenshot({
        path: output + (mobile ? '/trope-modal-mobile-light.png' : '/trope-modal-desktop-dark.png'),
      });
      const info = page.getByRole('button', { name: 'About wagering' });
      assert.equal(await info.getAttribute('aria-expanded'), 'false');
      await info.click();
      assert.equal(await info.getAttribute('aria-expanded'), 'true');
      await page.getByText('Make your predictions!', { exact: true }).waitFor();
      await page.locator('.trope-info-modal').screenshot({
        path: output + (mobile ? '/trope-wager-help-mobile-light.png' : '/trope-wager-help-desktop-dark.png'),
      });
      assert.equal(await page.locator('.bingo-cell.wagered').count(), 0);
      if (mobile) await page.setViewportSize({ width: 320, height: 640 });
      assert(
        await page.locator('.modal-content').evaluate((modal) => {
          const bounds = modal.getBoundingClientRect();
          return (
            modal.scrollWidth <= modal.clientWidth &&
            [...modal.querySelectorAll('button')].every((button) => {
              const rect = button.getBoundingClientRect();
              return rect.left >= bounds.left && rect.right <= bounds.right;
            })
          );
        }),
        'Wager modal controls must fit without horizontal overflow',
      );
      assert.equal(await page.locator('.trope-info-modal button').last().innerText(), 'Cancel');
      await page.getByRole('button', { name: 'Cancel', exact: true }).scrollIntoViewIfNeeded();
      assert(
        await page.getByRole('button', { name: 'Cancel', exact: true }).evaluate((button) => {
          const bounds = button.getBoundingClientRect();
          return bounds.top >= 0 && bounds.bottom <= innerHeight;
        }),
        'The bottom Cancel button must remain reachable by scrolling',
      );
      await page.getByRole('button', { name: '🎯 Wager this trope', exact: true }).click();
      await page.locator('.bingo-cell.wagered').waitFor();
      await cell.click();
      await page.getByRole('button', { name: '🎯 Remove wager', exact: true }).click();
      await page.locator('.bingo-cell.wagered').waitFor({ state: 'hidden' });
      if (mobile) await page.setViewportSize({ width: 390, height: 900 });
    }
  });
  await check('explicit ready checks replicate without wagers and do not block starting', async () => {
    for (const page of pages.slice(0, 2)) await page.getByRole('button', { name: "I'm ready", exact: true }).click();
    for (const page of pages) await page.getByText('2 / 10 players ready', { exact: true }).waitFor();
    assert.equal((await state(host)).players[session.myId].wagered.length, 0);
    await pages[1].getByRole('button', { name: 'Not ready', exact: true }).click();
    for (const page of pages) await page.getByText('1 / 10 players ready', { exact: true }).waitFor();
  });
  await check('host starts play and all ten pages update', async () => {
    await startGame(host);
    for (const page of pages) {
      await page.locator('.reaction-bar').waitFor({ state: 'visible' });
    }
  });
  await feature('heart reactions stay click-through above menu and board controls', async () => {
    const sender = pages[2];
    for (const receiver of [host, pages[5]]) {
      const coverTarget = async (target) => {
        for (let index = 0; index < 12; index++) await sender.locator('.reaction-bar button').last().click();
        await receiver.locator('.reaction-bubble').first().waitFor();
        await target.scrollIntoViewIfNeeded();
        const bounds = await target.boundingBox();
        const center = { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 };
        await receiver.locator('.reaction-bubble').evaluateAll((bubbles, point) => {
          for (const bubble of bubbles) {
            Object.assign(bubble.style, {
              left: `${point.x}px`,
              top: `${point.y}px`,
              bottom: 'auto',
              animation: 'none',
              transform: 'translate(-50%, -50%)',
            });
          }
        }, center);
        assert(
          await target.evaluate(
            (element, point) => element.contains(document.elementFromPoint(point.x, point.y)),
            center,
          ),
        );
        await target.click();
      };
      await coverTarget(receiver.getByRole('button', { name: 'Menu', exact: true }));
      await receiver.locator('.game-menu-panel').waitFor();
      await receiver.locator('.game-menu-overlay').click({ position: { x: 1, y: 1 } });
      await coverTarget(receiver.locator('.bingo-cell').first());
      await receiver.getByRole('button', { name: /Submit to the group/ }).waitFor();
      await closeModal(receiver);
    }
  });
  await feature('secondary menu tools are grouped under Advanced Options on desktop and mobile', async () => {
    for (const [page, label] of [
      [host, 'desktop'],
      [pages[1], 'mobile'],
    ]) {
      await page.getByRole('button', { name: 'Menu', exact: true }).click();
      const panel = page.locator('.game-menu-panel');
      const expander = panel.locator('.menu-expander');
      if ((await expander.getAttribute('aria-expanded')) === 'true') await expander.click();
      assert.equal(await panel.getByRole('button', { name: 'Badge Progress', exact: true }).count(), 0);
      assert.equal(await panel.getByRole('button', { name: 'Accessibility', exact: true }).count(), 0);
      assert.equal(await panel.getByRole('button', { name: /Accepted Tropes|Claim Queue/ }).count(), 0);
      await page.screenshot({ path: output + '/' + label + '-simple-menu.png', fullPage: true });
      await expander.click();
      await panel.locator('.menu-section-toggle').filter({ hasText: 'Explore & Stats' }).click();
      await panel.getByRole('button', { name: 'Accepted Tropes (0)', exact: true }).waitFor();
      await panel.getByRole('button', { name: 'Claim Queue (0)', exact: true }).waitFor();
      await page.screenshot({ path: output + '/' + label + '-explore-menu.png', fullPage: true });
      await panel.locator('.menu-section-toggle').filter({ hasText: 'My Tools' }).click();
      await panel.getByRole('button', { name: 'Accessibility', exact: true }).waitFor();
      assert.equal(await panel.getByRole('button', { name: /Accepted Tropes|Claim Queue/ }).count(), 0);
      await page.screenshot({ path: output + '/' + label + '-personal-menu.png', fullPage: true });
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      await page.locator('.game-menu-overlay').dispatchEvent('click');
    }
  });
  await feature('badge progress is available before earning a badge on desktop and mobile', async () => {
    for (const [page, label] of [
      [host, 'desktop'],
      [pages[5], 'mobile'],
    ]) {
      await page.getByRole('button', { name: 'Your player options', exact: true }).click();
      await page.getByRole('button', { name: 'Badge Progress', exact: true }).click();
      await page.getByRole('heading', { name: 'Badge Progress', exact: true }).waitFor();
      assert.equal(await page.getByRole('progressbar').count(), 3);
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      await page.screenshot({ path: output + '/' + label + '-badge-progress.png', fullPage: true });
      await closeModal(page);
    }
    for (const page of pages)
      await page.evaluate(() => {
        window.__badgeNotices = [];
        let previous = '';
        new MutationObserver(() => {
          const text = document.querySelector('.badge-announcement')?.textContent || '';
          if (text && text !== previous && !window.__badgeNotices.includes(text)) window.__badgeNotices.push(text);
          previous = text;
        }).observe(document.body, { childList: true, subtree: true, characterData: true });
      });
  });
  await feature('six-vote majority and accepted trope propagate to ten UIs', async () => {
    const cell = host.locator('.bingo-cell').first();
    const text = await cell.innerText();
    await cell.click();
    await host.getByRole('button', { name: /Submit to the group/ }).click();
    const originalVotes = (await state(host)).pendingClaim.votes;
    await pages[5].getByRole('button', { name: 'Close vote' }).click();
    await menu(pages[5], 'QR Code');
    await closeModal(pages[5]);
    assert.deepEqual((await state(host)).pendingClaim.votes, originalVotes);
    await pages[5].getByRole('button', { name: 'Restore vote' }).click();
    await pages[5].getByRole('button', { name: /Agree, it happened/ }).waitFor();
    assert(await pages[5].evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    report.checks.push({
      name: 'pending vote can be hidden for invite QR and restored without casting a vote',
      outcome: 'PASS',
    });
    await Promise.all(
      pages.slice(1, 5).map((page) => page.getByRole('button', { name: /Agree, it happened/ }).click()),
    );
    assert((await state(host)).pendingClaim);
    await pages[5].getByRole('button', { name: /Agree, it happened/ }).click();
    for (const page of pages) {
      await page.locator('.modal').waitFor({ state: 'hidden' });
      await menu(page, /Accepted Tropes \(1\)/, 'Explore & Stats');
      assert((await page.locator('.modal').innerText()).includes(text));
      await closeModal(page);
    }
  });
  await feature('only players who missed the completed vote get dismissible inline catch-up', async () => {
    for (const page of pages.slice(0, 6))
      assert.equal(await page.getByRole('region', { name: 'Game catch-up' }).count(), 0);
    for (const page of pages.slice(6)) {
      const panel = page.getByRole('region', { name: 'Game catch-up' });
      await panel.getByRole('heading', { name: 'You missed a vote', exact: true }).waitFor();
      assert((await panel.innerText()).includes('you did not vote'));
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      await panel.getByRole('button', { name: 'Dismiss catch-up' }).click();
      assert.equal(await panel.count(), 0);
    }
  });
  await feature('shared trope search, activity feed, wagers, stats and marathon views', async () => {
    const helper = pages[5].locator('.players-list > li').filter({ hasText: /Browser 6\b/ });
    await helper.getByRole('button', { name: /Team Player/ }).waitFor();
    await helper.getByRole('button', { name: /Team Player/ }).click();
    await pages[5].getByRole('heading', { name: 'Team Player', exact: true }).waitFor();
    assert.equal(
      await pages[5].getByRole('progressbar', { name: 'Consensus Builder progress' }).getAttribute('value'),
      '1',
    );
    await closeModal(pages[5]);
    for (let round = 0; round < 2; round++) {
      const accepted = (await state(host)).acceptedTropes;
      const cells = host.locator('.bingo-cell');
      let chosen = 0;
      while (accepted.includes(await cells.nth(chosen).innerText())) chosen += 1;
      await cells.nth(chosen).click();
      await host.getByRole('button', { name: /Submit to the group/ }).click();
      await Promise.all(
        pages.slice(1, 6).map((page) => page.getByRole('button', { name: /Agree, it happened/ }).click()),
      );
      for (const page of pages) await page.locator('.modal').waitFor({ state: 'hidden' });
    }
    for (const page of pages) {
      const row = page.locator('.players-list > li').filter({ hasText: /Browser 6\b/ });
      await row.getByRole('button', { name: /Consensus Builder/ }).waitFor();
      assert.equal(await row.getByRole('button', { name: /Team Player/ }).count(), 0);
    }
    await helper.getByRole('button', { name: /Consensus Builder/ }).click();
    await pages[5].getByRole('heading', { name: 'Consensus Builder', exact: true }).waitFor();
    assert((await pages[5].locator('.modal').innerText()).includes('at least three'));
    assert.equal(
      await pages[5].getByRole('progressbar', { name: 'Watch Party MVP progress' }).getAttribute('value'),
      '3',
    );
    await closeModal(pages[5]);
    const evidence = await state(host);
    const expectedAwards = getPlayerAwards(Object.values(evidence.players), evidence)[session.myId];
    const latestAwards = getLatestPlayerAwards(Object.values(evidence.players), evidence)[session.myId];
    const hostAwards = [latestAwards.superlative, latestAwards.badge].filter(Boolean);
    assert(expectedAwards.superlatives.length + expectedAwards.badges.length >= hostAwards.length);
    report.hostAwards = {
      superlatives: expectedAwards.superlatives.map((award) => award.name),
      badges: expectedAwards.badges.map((award) => award.name),
      displayed: hostAwards.map((award) => award.name),
      stats: evidence.superlativeStats[session.myId],
    };
    const hostRow = host
      .locator('.players-list > li')
      .filter({ has: host.getByRole('button', { name: 'Your player options', exact: true }) });
    for (const award of hostAwards) {
      await hostRow
        .getByRole('button', {
          name: `${award.kind === 'badge' ? 'Badge' : 'Superlative'}: ${award.name}`,
          exact: true,
        })
        .waitFor();
    }
    await pages[5].screenshot({ path: output + '/mobile-badge-upgrade.png', fullPage: true });
    await host.screenshot({ path: output + '/desktop-badge-upgrade.png', fullPage: true });
    report.checks.push({
      name: 'Team Player upgrades to Consensus Builder while all earned badges and superlatives remain visible',
      outcome: 'PASS',
    });
    await Promise.all(
      pages.map((page) =>
        page.waitForFunction(() => window.__badgeNotices.some((text) => text.includes('Consensus Builder')), null, {
          timeout: 45_000,
        }),
      ),
    );
    const announcements = await Promise.all(pages.map((page) => page.evaluate(() => window.__badgeNotices)));
    for (const notices of announcements)
      assert.equal(notices.filter((text) => text.includes('Consensus Builder')).length, 1);
    report.badgeAnnouncements = announcements;
    await pages[5].screenshot({ path: output + '/mobile-badge-announcement.png', fullPage: true });
    await host.screenshot({ path: output + '/desktop-badge-announcement.png', fullPage: true });
    report.checks.push({
      name: 'queued badge upgrade announcements reach all ten viewers exactly once',
      outcome: 'PASS',
    });
    await menu(pages[1], /All Tropes/, 'Explore & Stats');
    const search = pages[1].locator('.modal input[type="search"], .modal input[type="text"]').first();
    if (await search.count()) {
      await search.fill('nonexistent trope xyz');
      assert((await pages[1].locator('.modal').innerText()).match(/No|0|matching/i));
    }
    await closeModal(pages[1]);
    for (const name of [/All Wagers/, /Activity Feed/, /Game Stats/, /Marathon History/]) {
      await menu(pages[1], name, 'Explore & Stats');
      await pages[1].locator('.modal').waitFor();
      assert((await pages[1].locator('.modal').innerText()).length > 10);
      await closeModal(pages[1]);
    }
  });
  await feature('personal tools open correctly for an ordinary player', async () => {
    for (const name of [/Manage Wagers/, /Submit Custom Trope/, /Swap My Whole Board/]) {
      await menu(pages[2], name, 'My Tools');
      await pages[2].locator('.modal').waitFor();
      await closeModal(pages[2]);
    }
    await menu(pages[2], /Board Focus/, 'My Tools');
    await pages[2].getByRole('button', { name: /Unfocus/ }).click();
  });
  await feature('custom replacement of an accepted off-board trope updates all ten players unmarked', async () => {
    const before = await state(host);
    let proposer;
    let proposerId;
    let target;
    for (const page of [...pages.filter((_, index) => index % 2), ...pages.filter((_, index) => !(index % 2))]) {
      const id = await page.evaluate(() => JSON.parse(sessionStorage.getItem('movie-bingo-session')).myId);
      const candidate = before.acceptedTropes.find((text) => !before.players[id].board.includes(text));
      if (candidate) {
        proposer = page;
        proposerId = id;
        target = candidate;
        break;
      }
    }
    assert(proposer, 'An accepted trope must be selectable even when absent from the proposer board');
    const replacementText = 'Browser custom couch replacement';
    await menu(proposer, /Submit Custom Trope/, 'My Tools');
    await proposer.getByLabel('Trope description').fill(replacementText);
    await proposer.getByRole('checkbox', { name: 'Replace an existing trope' }).check();
    await proposer.getByLabel('Trope to replace').selectOption(target);
    assert((await proposer.locator('.modal').innerText()).includes('bingos may be lost'));
    assert(await proposer.locator('.modal-content').evaluate((modal) => modal.scrollWidth <= modal.clientWidth));
    await proposer.getByRole('button', { name: 'Submit for approval', exact: true }).click();
    const voters = pages.filter((page) => page !== proposer).slice(0, 5);
    for (const page of voters) {
      await page.getByText(replacementText, { exact: true }).waitFor();
      assert((await page.locator('.modal').innerText()).includes('not a claim that the new trope has happened'));
    }
    await Promise.all(voters.map((page) => page.getByRole('button', { name: /Agree, swap it out/ }).click()));
    for (const page of pages) {
      await page.locator('.swap-claim-modal').waitFor({ state: 'hidden' });
      const after = await state(page);
      assert.equal(after.tropePool.length, before.tropePool.length);
      assert(after.tropePool.includes(replacementText));
      assert(!after.tropePool.includes(target));
      assert(!after.acceptedTropes.includes(target));
      assert(!after.acceptedTropes.includes(replacementText));
      assert(!after.acceptedCalls?.[target]);
      assert(!after.acceptedTropeProposers?.[target]);
      assert.deepEqual(after.players[proposerId].board, before.players[proposerId].board);
      for (const [id, player] of Object.entries(before.players)) {
        const index = player.board.indexOf(target);
        if (index === -1) continue;
        assert.equal(after.players[id].board[index], replacementText);
        assert(!after.players[id].marked.includes(index));
        assert(!after.players[id].wagered.includes(index));
      }
      const localId = await page.evaluate(() => JSON.parse(sessionStorage.getItem('movie-bingo-session')).myId);
      if (before.players[localId].board.includes(target)) {
        const cell = page.locator('.bingo-cell').filter({ hasText: replacementText });
        await cell.waitFor();
        assert(!(await cell.getAttribute('class')).split(/\s+/).includes('marked'));
      }
      assert.equal(after.claimHistory.at(-1).replacementText, replacementText);
    }
  });
  await feature('self stats and profile editor, read-only movie details and Help', async () => {
    await pages[3].getByRole('button', { name: 'Your player options' }).click();
    await pages[3].getByRole('button', { name: /View Stats/ }).click();
    await closeModal(pages[3]);
    await pages[3].getByRole('button', { name: 'Your player options' }).click();
    await pages[3].getByRole('button', { name: /Edit Name & Avatar/ }).click();
    await waitForTool(pages[3]);
    assert((await pages[3].locator('.modal input[type="text"]').count()) > 0);
    await closeModal(pages[3]);
    await pages[3].getByRole('button', { name: /Ten-player screening/ }).click();
    await waitForTool(pages[3]);
    assert.equal(await pages[3].getByRole('button', { name: 'Use manual title' }).count(), 0);
    await closeModal(pages[3]);
    await pages[3].getByRole('button', { name: 'Help', exact: true }).click();
    await waitForTool(pages[3]);
    for (const summary of await pages[3].locator('.modal summary').all()) await summary.click();
    assert((await pages[3].locator('.modal').innerText()).includes('Disconnects'));
    await closeModal(pages[3]);
  });
  await feature('accessibility controls, theme, sound, tutorial and invite QR', async () => {
    await menu(pages[4], 'Accessibility', 'My Tools');
    const boxes = pages[4].locator('.modal').getByRole('checkbox');
    assert((await boxes.count()) >= 3);
    for (let index = 0; index < (await boxes.count()); index++) await boxes.nth(index).check();
    await closeModal(pages[4]);
    assert(await pages[4].evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await pages[4].getByRole('button', { name: 'Menu', exact: true }).click();
    await pages[4].getByRole('checkbox', { name: 'Light mode' }).check();
    assert(await pages[4].evaluate(() => !document.body.classList.contains('dark')));
    await pages[4].locator('.game-menu-overlay').click({ position: { x: 1, y: 1 } });
    await pages[4].getByRole('button', { name: /Unmute sound/ }).click();
    await pages[4].getByRole('button', { name: /Mute sound/ }).click();
    await menu(pages[4], /Start tutorial/);
    const pause = pages[4].getByRole('button', { name: /Pause tutorial/ });
    if (await pause.count()) await pause.click();
    else {
      await pages[4].keyboard.press('Escape');
    }
    await menu(pages[4], 'QR Code');
    await pages[4].locator('.modal').waitFor();
    assert((await pages[4].locator('.modal canvas, .modal svg, .modal img').count()) > 0);
    await closeModal(pages[4]);
  });
  await feature('account hosts use sign-in recovery while retaining session lifetime controls', async () => {
    await menu(host, /Session Lifetime/, 'Host Settings');
    await closeModal(host);
    await host.getByRole('button', { name: 'Menu', exact: true }).click();
    assert.equal(await host.getByRole('button', { name: /Host recovery password/ }).count(), 0);
    await host.locator('.game-menu-overlay').click({ position: { x: 1, y: 1 } });
  });
  await feature('host and old player see matching recovery countdowns; confirmation keeps the old seat', async () => {
    const source = pages[7];
    const sourceSession = await source.evaluate(() => JSON.parse(sessionStorage.getItem('movie-bingo-session')));
    await host.getByRole('button', { name: /Browser 7/, exact: false }).click();
    await host.getByLabel('Recover player from').selectOption(sourceSession.myId);
    await host.getByLabel('Response time').selectOption('300');
    await host.getByRole('button', { name: 'Recover player', exact: true }).click();
    await host.getByRole('button', { name: 'Send recovery prompt', exact: true }).click();
    await host.getByRole('heading', { name: 'Waiting for player response' }).waitFor();
    await source.getByRole('heading', { name: 'Are you still playing?' }).waitFor();
    const countdown = async (page) => {
      const text = await page.getByRole('timer', { name: 'Recovery countdown' }).innerText();
      const [minutes, seconds] = text.split(':').map(Number);
      return minutes * 60 + seconds;
    };
    const first = await countdown(host);
    assert(first >= 295 && first <= 300);
    assert(Math.abs(first - (await countdown(source))) <= 1);
    await host.screenshot({ path: output + '/host-recovery-countdown.png', fullPage: true });
    await source.screenshot({ path: output + '/player-recovery-countdown.png', fullPage: true });
    await host.waitForFunction(() => document.querySelector('.recovery-countdown')?.textContent !== '5:00');
    assert((await countdown(host)) < 300);
    await source.getByRole('button', { name: "I'm still playing", exact: true }).click();
    await host.getByRole('timer').waitFor({ state: 'hidden' });
    await source.getByRole('timer').waitFor({ state: 'hidden' });
    assert.equal((await state(host)).pendingBoardRecovery, null);
    assert.equal(Object.keys((await state(host)).players).length, 10);
  });
  await feature('ten-second recovery transfers identity and progress after the old tab disappears', async () => {
    const source = pages[7];
    const receiving = pages[6];
    const sourceSession = await source.evaluate(() => JSON.parse(sessionStorage.getItem('movie-bingo-session')));
    const receivingSession = await receiving.evaluate(() => JSON.parse(sessionStorage.getItem('movie-bingo-session')));
    const original = (await state(host)).players[sourceSession.myId];
    await host.getByRole('button', { name: /Browser 7/, exact: false }).click();
    await host.getByLabel('Recover player from').selectOption(sourceSession.myId);
    await host.getByLabel('Response time').selectOption('10');
    await host.getByRole('button', { name: 'Recover player', exact: true }).click();
    await host.getByRole('button', { name: 'Send recovery prompt', exact: true }).click();
    await source.getByRole('timer').waitFor();
    await source.close();
    pages.splice(7, 1);
    await host.getByRole('timer').waitFor({ state: 'hidden', timeout: 25_000 });
    const recovered = await state(receiving);
    assert.equal(recovered.players[sourceSession.myId], undefined);
    const seat = recovered.players[receivingSession.myId];
    assert.equal(seat.name, original.name);
    assert.equal(seat.avatar, original.avatar);
    assert.deepEqual(seat.board, original.board);
    assert.deepEqual(seat.marked, original.marked);
    assert.deepEqual(seat.wagered, original.wagered);
    assert(
      (await receiving.getByRole('button', { name: 'Your player options', exact: true }).innerText()).includes(
        original.name,
      ),
    );
    const saved = await receiving.evaluate(() => JSON.parse(sessionStorage.getItem('movie-bingo-session')));
    assert.equal(saved.myId, receivingSession.myId);
    assert.equal(saved.name, original.name);
    assert.equal(Object.keys(recovered.players).length, 9);
  });
  await feature('end-game recap reaches ten players and resume preserves the watch', async () => {
    const before = await state(host);
    await menu(host, /End Game/);
    await host
      .locator('.modal')
      .getByRole('button', { name: /End Game/ })
      .click();
    for (const page of pages) {
      await waitForTool(page);
      assert((await page.locator('.modal').innerText()).includes('Browser 10'));
      assert.equal(await page.getByRole('button', { name: /share recap/i }).count(), 0);
      await closeModal(page);
    }
    await menu(host, /Resume Game/);
    await host.waitForFunction(async () => {
      const response = await fetch('/__ten/rpc', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identity: localStorage.getItem('bingo-test-identity'), operation: 'view' }),
      });
      return (await response.json()).data?.state?.gameOver === false;
    });
    for (const page of pages) await page.getByText(/now watching/i).waitFor();
    const resumed = await state(host);
    assert.deepEqual(resumed.acceptedTropes, before.acceptedTropes);
    assert.deepEqual(resumed.tropePool, before.tropePool);
    for (const [id, player] of Object.entries(before.players)) {
      assert.deepEqual(resumed.players[id].board, player.board);
      assert.deepEqual(resumed.players[id].marked, player.marked);
      assert.deepEqual(resumed.players[id].wagered, player.wagered);
    }
  });
  await feature('play continues in nine browsers after the only host disconnects', async () => {
    // Stop live heartbeats before simulating expired host presence.
    await host.close();
    await fetch(base + '/__ten/rpc', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        identity: 'test-controller',
        operation: 'age',
        code: session.code,
        playerId: session.myId,
      }),
    });
    const player = pages[1];
    const before = await state(player);
    const existing = before.acceptedTropes;
    const playerId = await player.evaluate(() => JSON.parse(sessionStorage.getItem('movie-bingo-session')).myId);
    const text = before.players[playerId].board.find(
      (candidate) => before.tropePool.includes(candidate) && !existing.includes(candidate),
    );
    assert(text, 'The remaining player needs an unaccepted trope to claim');
    await player.getByRole('button', { name: `Board space: ${text}`, exact: true }).click();
    await player.getByRole('button', { name: /Submit to the group/ }).click();
    await Promise.all(
      pages.slice(2, 6).map((page) => page.getByRole('button', { name: /Agree, it happened/ }).click()),
    );
    for (const page of pages.slice(1)) await page.locator('.modal').waitFor({ state: 'hidden' });
    const saved = await state(player);
    assert.deepEqual(saved.acceptedTropes, [...existing, text]);
    assert.equal(saved.players[session.myId].connected, false);
    assert.deepEqual(saved.hostIds, [session.myId]);
  });
  await feature(
    'offline player reconnects with missed activity and fresh board marks without replay after refresh',
    async () => {
      const returning = pages.at(-1);
      const proposer = pages[1];
      const before = await state(returning);
      const returningId = await returning.evaluate(
        () => JSON.parse(sessionStorage.getItem('movie-bingo-session')).myId,
      );
      const proposerId = await proposer.evaluate(() => JSON.parse(sessionStorage.getItem('movie-bingo-session')).myId);
      const text = before.players[proposerId].board.find(
        (candidate) =>
          before.players[returningId].board.includes(candidate) && !before.acceptedTropes.includes(candidate),
      );
      assert(text, 'Both players need a shared unaccepted trope');
      const dismiss = returning.getByRole('button', { name: 'Dismiss catch-up' });
      if (await dismiss.count()) await dismiss.click();
      await returning.context().setOffline(true);
      await proposer.getByRole('button', { name: `Board space: ${text}`, exact: true }).click();
      await proposer.getByRole('button', { name: /Submit to the group/ }).click();
      await Promise.all(
        pages.slice(2, 6).map((page) => page.getByRole('button', { name: /Agree, it happened/ }).click()),
      );
      await proposer.locator('.modal').waitFor({ state: 'hidden' });
      await returning.context().setOffline(false);
      const panel = returning.getByRole('region', { name: 'Game catch-up' });
      await panel.getByRole('heading', { name: 'While you were away', exact: true }).waitFor();
      assert((await panel.innerText()).includes('you did not vote'));
      assert((await panel.innerText()).includes(`New marks on your board: ${text}`));
      await returning.getByRole('button', { name: `Board space: ${text}, accepted`, exact: true }).waitFor();
      await panel.getByRole('button', { name: 'Dismiss catch-up' }).click();
      await returning.reload({ waitUntil: 'domcontentloaded' });
      await returning.getByRole('button', { name: `Reconnect to ${session.code}`, exact: true }).click();
      await waitForGame(returning);
      assert.equal(await returning.getByRole('region', { name: 'Game catch-up' }).count(), 0);
    },
  );
  assert.equal(report.errors.length, 0, report.errors.join('\n'));
  assert.equal(report.payloadErrors?.length || 0, 0, 'Legitimate browser traffic was rejected by payload validation');
  assert.equal(report.checks.filter((entry) => entry.outcome === 'FAIL').length, 0, 'Some feature checks failed');
  report.completed = true;
} catch (error) {
  report.failure = error.stack;
  console.error(error.message);
  for (let index = 0; index < Math.min(2, pages.length); index++) {
    report['page' + index] = await pages[index]
      .locator('body')
      .innerText()
      .catch(() => 'unavailable');
    await pages[index].screenshot({ path: output + '/failure-' + index + '.png', fullPage: true }).catch(() => {});
  }
  process.exitCode = 1;
} finally {
  writeFileSync(output + '/report.json', JSON.stringify(report, null, 2));
  await browser.close();
  for (const responses of streams.values()) for (const response of responses) response.end();
  await server.close();
}
