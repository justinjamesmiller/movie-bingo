// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MAX_RELAY_READ_MS, MAX_RELAY_REQUEST_BYTES, readRelayPayload, validateRelayPayload } from './payload.js';

const request = (body, headers = {}) =>
  new Request('http://localhost/relay', { method: 'POST', body, headers, duplex: 'half' });

describe('bounded relay payload parsing', () => {
  afterEach(() => vi.useRealTimers());
  it('accepts bounded host verification requests without trusting client-supplied identities or expiry', () => {
    const body = { operation: 'verify-host', captchaToken: 'challenge', email: 'host@example.com' };
    expect(validateRelayPayload(body)).toEqual(body);
    for (const changed of [
      { captchaToken: '' },
      { captchaToken: 'x'.repeat(2049) },
      { receipt: 'x'.repeat(2049) },
      { userId: 'another-user' },
      { expiresAt: Date.now() + 1 },
      { email: 'invalid' },
    ])
      expect(() => validateRelayPayload({ ...body, ...changed })).toThrow();
  });
  it('accepts the known game revision on heartbeats', () => {
    const body = { operation: 'heartbeat', code: 'ABCD', playerId: 'p1', revision: 4 };
    expect(validateRelayPayload(body)).toEqual(body);
    expect(() => validateRelayPayload({ ...body, revision: -1 })).toThrow();
  });
  it('accepts reports without a game and rejects blank, oversized, or spoofed report fields', () => {
    const report = { operation: 'report-problem', text: 'x'.repeat(1500), details: 'x'.repeat(2000) };
    expect(validateRelayPayload(report)).toEqual(report);
    for (const changes of [
      { text: ' \n ' },
      { text: 'x'.repeat(1501) },
      { details: 'x'.repeat(2001) },
      { email: 'not-an-email' },
      { code: '0000' },
      { playerId: 'another-user' },
      { playerName: 'Someone else' },
      { threadId: '123456789012345678' },
    ]) {
      expect(() => validateRelayPayload({ ...report, ...changes })).toThrow();
    }
  });

  it('cancels a stalled body after the total read deadline', async () => {
    vi.useFakeTimers();
    const cancel = vi.fn();
    const stream = new ReadableStream({ start() {}, cancel });
    const reading = readRelayPayload(request(stream));
    const rejection = expect(reading).rejects.toMatchObject({ status: 408 });
    await vi.advanceTimersByTimeAsync(MAX_RELAY_READ_MS);
    await rejection;
    expect(cancel).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });
  it('reads valid UTF-8 requests without requiring Content-Length', async () => {
    const body = { operation: 'join', name: 'Movie 🎬', code: 'ABCD' };
    expect(await readRelayPayload(request(JSON.stringify(body)))).toEqual(body);
  });

  it('rejects a declared oversized body before reading its stream', async () => {
    const read = vi.fn();
    await expect(
      readRelayPayload({
        headers: new Headers({ 'content-length': String(MAX_RELAY_REQUEST_BYTES + 1) }),
        body: { getReader: read },
      }),
    ).rejects.toMatchObject({ status: 413 });
    expect(read).not.toHaveBeenCalled();
  });

  it('bounds actual streamed bytes even when Content-Length claims a smaller size', async () => {
    const cancel = vi.fn();
    const stream = new ReadableStream({
      start(controller) {
        controller.enqueue(new Uint8Array(MAX_RELAY_REQUEST_BYTES + 1));
      },
      cancel,
    });
    await expect(readRelayPayload(request(stream, { 'content-length': '1' }))).rejects.toMatchObject({ status: 413 });
    expect(cancel).toHaveBeenCalledTimes(1);
  });

  it.each(['null', '[]', '{bad JSON', '{"operation":"join","__proto__":{}}', '{"nested":{"constructor":{}}}'])(
    'rejects invalid or dangerous JSON: %s',
    async (body) => {
      await expect(readRelayPayload(request(body))).rejects.toMatchObject({ status: 400 });
    },
  );

  it('rejects excessive nesting before operation handling', async () => {
    let nested = {};
    for (let index = 0; index < 20; index++) nested = { child: nested };
    await expect(readRelayPayload(request(JSON.stringify(nested)))).rejects.toMatchObject({ status: 400 });
  });
});

function sampleState() {
  const board = Array.from({ length: 25 }, (_, index) => `Trope ${index}`);
  return {
    code: 'ABCD',
    rev: 0,
    serverRevision: 0,
    players: { p1: { id: 'p1', name: 'Host', avatar: '🎬', seat: 0, connected: true, board, marked: [], wagered: [] } },
    seatOrder: ['p1'],
    hostIds: ['p1'],
    acceptedTropes: [],
    tropePool: board,
    genres: ['horror'],
    subgenreSelections: [],
    freeSpace: false,
    started: false,
    gameOver: false,
  };
}
const published = (action) => ({
  operation: 'publish',
  code: 'ABCD',
  playerId: 'p1',
  message: { t: 'action', from: 'p1', action },
});

describe('relay payload schemas', () => {
  it('accepts lobby pool additions in actions, snapshots, and resolution messages', () => {
    const action = published({ t: 'proposeCustom', text: 'New lobby trope', poolOnly: true });
    expect(validateRelayPayload(action).message.action.poolOnly).toBe(true);

    const state = sampleState();
    state.pendingClaim = {
      claimId: 'lobby-proposal',
      byId: 'p1',
      text: 'New lobby trope',
      kind: 'mark',
      custom: true,
      poolOnly: true,
      votes: { p1: true },
      totalPlayers: 1,
    };
    expect(
      validateRelayPayload({ operation: 'create', code: 'ABCD', playerId: 'p1', state }).state.pendingClaim,
    ).toMatchObject({ poolOnly: true });
    const resolved = {
      operation: 'publish',
      code: 'ABCD',
      playerId: 'p1',
      message: {
        t: 'resolved',
        text: 'New lobby trope',
        kind: 'mark',
        custom: true,
        poolOnly: true,
        approved: true,
        byId: 'p1',
        approvedBy: [],
        disagreeRationaleCounts: {},
        wagerFreedIds: [],
        missedCalls: [],
      },
    };
    expect(validateRelayPayload(resolved).message.poolOnly).toBe(true);
  });

  it('accepts bounded free-form permanent recommendations with an optional email and rejects malformed requests', () => {
    const body = {
      operation: 'recommend-tropes',
      code: 'ABCD',
      playerId: 'p1',
      text: 'Horror/slasher: weird sound\nExample: footsteps in an empty hallway.',
      submissionId: crypto.randomUUID(),
      part: 1,
    };
    expect(validateRelayPayload(body)).toEqual(body);
    expect(validateRelayPayload({ ...body, email: 'reply@example.com' })).toMatchObject({ email: 'reply@example.com' });
    for (const change of [
      { text: ' ' },
      { text: 'a'.repeat(3501) },
      { email: 'not an email' },
      { part: 0 },
      { submissionId: 'not-a-uuid' },
      { userId: 'someone-else' },
      { threadId: '123456789012345678' },
    ]) {
      expect(() => validateRelayPayload({ ...body, ...change })).toThrow('Invalid relay payload');
    }
  });

  it('validates account game listing and resumption without trusting client-supplied account IDs', () => {
    for (const body of [
      { operation: 'list-host-games' },
      { operation: 'list-host-games', cursor: 'ABCD' },
      { operation: 'resume-host-game', code: 'ABCD' },
    ]) {
      expect(validateRelayPayload(body)).toEqual(body);
      expect(() => validateRelayPayload({ ...body, userId: 'another-account' })).toThrow('Invalid relay payload');
    }
    expect(() => validateRelayPayload({ operation: 'list-host-games', cursor: 'bad' })).toThrow(
      'Invalid relay payload',
    );
  });
  it('accepts custom replacement snapshots without genre selection and rejects inconsistent replacement metadata', () => {
    const state = sampleState();
    state.started = true;
    state.acceptedTropes = ['Trope 0'];
    state.pendingClaim = {
      claimId: 'custom-replacement',
      byId: 'p1',
      text: 'Trope 0',
      kind: 'replace',
      custom: true,
      replacementText: 'New custom trope',
      votes: { p1: true },
      totalPlayers: 1,
    };
    const body = { operation: 'create', code: 'ABCD', playerId: 'p1', state };
    expect(validateRelayPayload(body).state.pendingClaim).toMatchObject({
      kind: 'replace',
      replacementText: 'New custom trope',
    });
    for (const change of [
      { custom: false },
      { kind: 'mark' },
      { text: 'Missing target' },
      { replacementText: 'Trope 1' },
      { replacementText: 'x'.repeat(61) },
    ]) {
      expect(() =>
        validateRelayPayload({ ...body, state: { ...state, pendingClaim: { ...state.pendingClaim, ...change } } }),
      ).toThrow('Invalid relay payload');
    }
  });

  it.each([
    { t: 'claim', index: 0, sceneContext: { note: 'A scene', timestamp: 'around the halfway point' } },
    { t: 'vote', claimId: 'claim-1', agree: true },
    { t: 'setWager', indices: [0, 1, 2, 3, 4] },
    { t: 'setReady', ready: true },
    { t: 'setReady', ready: false },
    {
      t: 'proposeCustom',
      text: 'Shoes on the couch',
      replaceText: 'Old trope',
      sceneContext: { note: 'Opening scene' },
    },
    { t: 'requestBoardRecovery', sourceId: 'p2', targetId: 'p3', timeoutSeconds: 300 },
    { t: 'respondToBoardRecovery', requestId: 'recovery-1' },
    { t: 'updateMovie', movie: { title: 'Manual title', poster: null } },
  ])('accepts the supported $t action envelope', (action) => {
    expect(validateRelayPayload(published(action))).toEqual(published(action));
  });

  it.each([
    { t: 'claim', index: 25 },
    { t: 'claim', index: -1 },
    { t: 'claim', index: 0, sceneContext: { timestamp: 'x'.repeat(121) } },
    { t: 'vote', claimId: 'claim-1', agree: 'yes' },
    { t: 'setWager', indices: Array(100).fill(0) },
    { t: 'setReady', ready: 'yes' },
    { t: 'proposeCustom', text: 'x'.repeat(61) },
    { t: 'proposeCustom', text: 'New trope', replaceText: '' },
    { t: 'proposeCustom', text: 'New trope', replaceText: 4 },
    { t: 'proposeCustom', text: ' __proto__ ' },
    { t: 'changeName', name: '   ' },
    { t: 'unknownAction' },
    { t: 'requestBoardRecovery', sourceId: 'p2', targetId: 'p3', timeoutSeconds: 20 },
  ])('rejects malformed $t action fields', (action) => {
    expect(() => validateRelayPayload(published(action))).toThrow('Invalid relay payload');
  });

  it('accepts the wager index collection limit and rejects an oversized collection', () => {
    const indices = Array.from({ length: 25 }, (_, index) => index);
    const body = published({ t: 'setWager', indices });
    expect(validateRelayPayload(body)).toEqual(body);
    const board = sampleState().players.p1.board;
    expect(validateRelayPayload(published({ t: 'setWager', indices: [0], board })).message.action.board).toEqual(board);
    expect(() => validateRelayPayload(published({ t: 'setWager', indices: [0], board: board.slice(1) }))).toThrow(
      'Invalid relay payload',
    );
    expect(() => validateRelayPayload(published({ t: 'setWager', indices: [...indices, 0] }))).toThrow(
      'Invalid relay payload',
    );
  });

  it('accepts consistent create and state snapshot envelopes', () => {
    const state = sampleState();
    expect(validateRelayPayload({ operation: 'create', code: 'ABCD', playerId: 'p1', state })).toMatchObject({ state });
    expect(
      validateRelayPayload({
        operation: 'publish',
        code: 'ABCD',
        playerId: 'p1',
        expectedRevision: 0,
        message: { t: 'state', state },
      }),
    ).toMatchObject({ expectedRevision: 0 });
  });

  it('accepts a Holiday game and Christmas movie metadata', () => {
    const state = sampleState();
    state.genres = ['horror', 'holiday'];
    state.subgenreSelections = [{ genre: 'holiday', subgenre: 'christmas' }];
    state.movie = {
      title: 'Terrifier 3',
      year: '2024',
      type: 'movie',
      poster: null,
      imdbID: 'tt27911000',
      genres: ['horror', 'holiday'],
      subgenreSelections: [{ genre: 'holiday', subgenre: 'christmas' }],
    };

    expect(
      validateRelayPayload({
        operation: 'create',
        code: 'ABCD',
        playerId: 'p1',
        state,
      }),
    ).toMatchObject({ state });
  });

  it('accepts unavailable movie metadata from lookup and normalized movie snapshots', () => {
    const movie = {
      title: 'Terrifier 3',
      year: null,
      type: null,
      poster: null,
      imdbID: null,
      director: null,
      actors: null,
    };
    expect(validateRelayPayload(published({ t: 'updateMovie', movie }))).toEqual(
      published({ t: 'updateMovie', movie }),
    );
    const state = { ...sampleState(), movie };
    expect(validateRelayPayload({ operation: 'create', code: 'ABCD', playerId: 'p1', state })).toMatchObject({
      state,
    });
    expect(() => validateRelayPayload(published({ t: 'updateMovie', movie: { ...movie, director: 123 } }))).toThrow(
      'Invalid relay payload',
    );
  });

  it.each(['board', 'roster', 'host', 'revision', 'code'])('rejects inconsistent %s snapshots', (kind) => {
    const state = sampleState();
    const body = {
      operation: 'publish',
      code: 'ABCD',
      playerId: 'p1',
      expectedRevision: 0,
      message: { t: 'state', state },
    };
    if (kind === 'board') state.players.p1.board.pop();
    if (kind === 'roster') state.seatOrder.push('p1');
    if (kind === 'host') state.hostIds.push('p2');
    if (kind === 'revision') body.expectedRevision = 1;
    if (kind === 'code') state.code = 'EFGH';
    expect(() => validateRelayPayload(body)).toThrow();
  });

  it('rejects unknown operations, message types, and unrecognized envelope fields', () => {
    expect(() => validateRelayPayload({ operation: 'admin', code: 'ABCD' })).toThrow();
    expect(() =>
      validateRelayPayload({ operation: 'publish', code: 'ABCD', playerId: 'p1', message: { t: 'arbitrary' } }),
    ).toThrow();
    expect(() => validateRelayPayload({ operation: 'join', code: 'ABCD', isHost: true })).toThrow();
  });

  it.each(['missing proposer approval', 'bad wager fields', 'bad statistics', 'invalid date', 'missing recovery seat'])(
    'rejects malformed nested state: %s',
    (kind) => {
      const state = sampleState();
      if (kind === 'missing proposer approval')
        state.pendingClaim = {
          claimId: 'claim-1',
          byId: 'p1',
          text: 'Trope 0',
          kind: 'mark',
          votes: {},
          totalPlayers: 1,
        };
      if (kind === 'bad wager fields')
        state.pendingClaim = {
          claimId: 'claim-1',
          byId: 'p1',
          text: '',
          kind: 'wagerChange',
          votes: { p1: true },
          totalPlayers: 1,
          add: 'not an array',
        };
      if (kind === 'bad statistics') state.superlativeStats = { p1: { submissions: 'a lot' } };
      if (kind === 'invalid date') state.sessionExpiresAt = Number.MAX_SAFE_INTEGER;
      if (kind === 'missing recovery seat')
        state.pendingBoardRecovery = {
          id: 'recovery-1',
          byId: 'p1',
          sourceId: 'p2',
          targetId: 'p1',
          expiresAt: Date.now() + 1000,
        };
      expect(() => validateRelayPayload({ operation: 'create', code: 'ABCD', playerId: 'p1', state })).toThrow();
    },
  );
});
