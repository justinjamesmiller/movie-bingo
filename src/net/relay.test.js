import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetFakeSupabase, setFakePlayerLastSeen } from '../test/fakeSupabase.js';
import { getPlayerAwards, getPlayerSuperlatives, getSuperlativeMetrics } from '../utils/superlatives.js';
import { validateRelayPayload } from '../../supabase/functions/game-relay/payload.js';
import { getCompletedLines } from '../utils/bingoLines.js';

vi.mock('@supabase/supabase-js', async () => {
  const fake = await import('../test/fakeSupabase.js');
  return { createClient: fake.createClient };
});

vi.stubEnv('VITE_SUPABASE_URL', 'http://localhost/fake');
vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'fake-anon-key');

const { GameClient, applyServerGameAction } = await import('./relay.js');

// Broadcast delivery in the fake bus goes through a couple of chained
// microtasks (sender -> host -> back out to everyone), so give pending
// messages a few ticks to fully settle before asserting on state.
async function flush(times = 8) {
  for (let i = 0; i < times; i++) {
    await Promise.resolve();
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
}

async function waitForRelayEvent(client, type) {
  for (let attempt = 0; attempt < 15; attempt++) {
    if (client.events.some((event) => event.type === type)) return;
    await new Promise((resolve) => setTimeout(resolve, 100));
    await flush(2);
  }
}

// Wraps a GameClient with a live-updating `state`/`events` view, populated
// from the same onState/onEvent callbacks the real UI layer would use.
function makeTrackedClient() {
  const events = [];
  const states = [];
  let state = null;
  let myId = null;
  const client = new GameClient({
    onState: (s, id) => {
      state = { ...s };
      states.push(structuredClone(s));
      myId = id;
    },
    onEvent: (evt) => events.push(evt),
  });
  return {
    client,
    events,
    states,
    get authUserId() {
      return client.supabase.auth.currentUserId();
    },
    setAuthUserId(id) {
      client.supabase.auth.setTestUserId(id);
    },
    get state() {
      return state;
    },
    get myId() {
      return myId;
    },
  };
}

describe('GameClient', () => {
  it('lets only a host delete the game and removes everyone else from it', async () => {
    const host = makeTrackedClient();
    const guest = makeTrackedClient();
    try {
      const code = await host.client.hostGame('Host', ['horror'], [], false, {}, 40);
      await guest.client.joinGame(code, 'Guest');
      await flush();
      await expect(guest.client.deleteGame()).rejects.toThrow('Only a host');
      expect(guest.events.some((event) => event.type === 'kicked')).toBe(false);
      await host.client.deleteGame();
      await flush();
      expect(guest.events).toContainEqual({
        type: 'kicked',
        reason: 'This game was deleted or is no longer available.',
      });
      expect(host.events.some((event) => event.type === 'kicked')).toBe(false);
      await expect(makeTrackedClient().client.joinGame(code, 'Late')).rejects.toThrow();
    } finally {
      host.client.destroy();
      guest.client.destroy();
    }
  });

  it('stops reconnecting when the heartbeat reports that the game no longer exists', async () => {
    const host = makeTrackedClient();
    try {
      await host.client.hostGame('Host', ['horror'], [], false, {}, 40);
      vi.spyOn(host.client, '_relayRequest').mockRejectedValue(Object.assign(new Error('gone'), { status: 404 }));
      await expect(host.client._heartbeat()).rejects.toThrow('gone');
      expect(host.events.filter((event) => event.type === 'kicked')).toHaveLength(1);
      expect(host.client._destroyed).toBe(true);
    } finally {
      host.client.destroy();
    }
  });

  it('applies lobby rules immediately and puts mid-game rule changes to a vote', async () => {
    const host = makeTrackedClient();
    const guest = makeTrackedClient();
    try {
      const code = await host.client.hostGame('Host', ['horror'], [], false, {}, 40);
      await guest.client.joinGame(code, 'Guest');
      await host.client.updateRules({
        winPatterns: ['lines'],
        teams: { mode: 'combined', assignment: 'random', count: 2 },
      });
      await flush();
      expect(guest.state.teams).toMatchObject({ mode: 'combined' });
      expect(guest.state.players[host.myId].team).not.toBe(guest.state.players[guest.myId].team);
      const guestTeam = host.state.players[guest.myId].team;
      await guest.client.setTeam(guest.myId, host.state.players[host.myId].team);
      await flush();
      expect(host.state.players[guest.myId].team).toBe(guestTeam);
      await host.client.setTeam(guest.myId, host.state.players[host.myId].team);
      await flush();

      const hostTeam = host.state.players[host.myId].team;
      const otherTeam = 1 - hostTeam;
      await guest.client.renameTeam(hostTeam, '  Popcorn   Pals  ');
      await flush();
      expect(host.state.teamNames).toEqual({ [hostTeam]: 'Popcorn Pals' });
      await guest.client.renameTeam(otherTeam, 'Not mine');
      await flush();
      expect(host.state.teamNames).toEqual({ [hostTeam]: 'Popcorn Pals' });
      await host.client.renameTeam(otherTeam, 'Critics');
      await host.client.renameTeam(hostTeam, '');
      await flush();
      expect(guest.state.teamNames).toEqual({ [otherTeam]: 'Critics' });
      await flush();
      expect(host.state.players[guest.myId].team).toBe(host.state.players[host.myId].team);

      await host.client.startGame();
      await flush();
      await host.client.updateRules({
        winPatterns: ['lines', 'corners'],
        teams: { mode: 'shared', assignment: 'random', count: 2 },
      });
      await flush();
      expect(guest.state.pendingClaim).toMatchObject({ kind: 'rules' });
      expect(guest.state.winPatterns).toEqual(['lines']);
      await guest.client.vote(guest.state.pendingClaim.claimId, true);
      await flush();
      expect(guest.state.winPatterns).toEqual(['lines', 'corners']);
      expect(guest.state.teams.mode).toBe('shared');
      const hostSeat = guest.state.players[host.myId];
      const guestSeat = guest.state.players[guest.myId];
      if (hostSeat.team === guestSeat.team) expect(guestSeat.board).toEqual(hostSeat.board);
    } finally {
      host.client.destroy();
      guest.client.destroy();
    }
  });

  it('votes on an in-game unmarked addition without changing boards, marks or calls', async () => {
    const host = makeTrackedClient();
    const guest = makeTrackedClient();
    try {
      const code = await host.client.hostGame('Host', ['horror'], [], false, {}, 40);
      await guest.client.joinGame(code, 'Guest');
      await host.client.startGame();
      await flush();
      const before = structuredClone(host.state);
      await guest.client.proposeCustomTrope(
        'Unmarked candidate',
        { note: 'Ignored for pool additions' },
        undefined,
        true,
      );
      await flush();
      expect(host.state.pendingClaim).toMatchObject({ poolOnly: true, sceneContexts: [] });
      await host.client.vote(host.state.pendingClaim.claimId, false, 'Too vague');
      await flush();
      expect(host.state.tropePool).not.toContain('Unmarked candidate');
      expect(host.state.claimHistory.at(-1)).toMatchObject({
        poolOnly: true,
        approved: false,
        reasons: { 'Too vague': 1 },
      });

      await guest.client.proposeCustomTrope('Unmarked addition', undefined, undefined, true);
      await flush();
      await host.client.vote(host.state.pendingClaim.claimId, true);
      await flush();
      for (const viewer of [host, guest]) {
        expect(viewer.state.tropePool).toContain('Unmarked addition');
        expect(viewer.state.acceptedTropes).not.toContain('Unmarked addition');
        expect(viewer.state.calls).toEqual(before.calls);
        for (const id of Object.keys(before.players)) {
          expect(viewer.state.players[id].board).toEqual(before.players[id].board);
          expect(viewer.state.players[id].marked).toEqual(before.players[id].marked);
        }
        expect(viewer.state.claimHistory.at(-1)).toMatchObject({ poolOnly: true, approved: true });
      }
    } finally {
      host.client.destroy();
      guest.client.destroy();
    }
  });

  it('adds an in-game solo trope unmarked immediately', async () => {
    const host = makeTrackedClient();
    try {
      await host.client.hostGame('Host', ['horror'], [], false, {}, 40);
      await host.client.startGame();
      await flush();
      await host.client.proposeCustomTrope('Solo unmarked addition', undefined, undefined, true);
      await flush();
      expect(host.state.pendingClaim).toBeNull();
      expect(host.state.tropePool).toContain('Solo unmarked addition');
      expect(host.state.acceptedTropes).not.toContain('Solo unmarked addition');
    } finally {
      host.client.destroy();
    }
  });

  it('votes on lobby additions without marking them, even if the host starts during voting', async () => {
    const host = makeTrackedClient();
    const guest = makeTrackedClient();
    try {
      const code = await host.client.hostGame('Host', ['horror'], [], false, {}, 40);
      await guest.client.joinGame(code, 'Guest');
      await flush();
      const boards = Object.fromEntries(
        Object.entries(host.state.players).map(([id, player]) => [id, [...player.board]]),
      );
      await guest.client.proposeCustomTrope('A new lobby trope', undefined, undefined, true);
      await flush();
      expect(host.state.pendingClaim).toMatchObject({ text: 'A new lobby trope', custom: true, poolOnly: true });
      expect(host.state.tropePool).not.toContain('A new lobby trope');
      await host.client.startGame();
      await flush();
      expect(host.state.started).toBe(true);
      await host.client.vote(host.state.pendingClaim.claimId, true);
      await flush();
      for (const viewer of [host, guest]) {
        expect(viewer.state.tropePool).toContain('A new lobby trope');
        expect(viewer.state.acceptedTropes).not.toContain('A new lobby trope');
        for (const [id, board] of Object.entries(boards)) {
          expect(viewer.state.players[id].board).toEqual(board);
          expect(viewer.state.players[id].marked).toEqual([]);
        }
      }
    } finally {
      host.client.destroy();
      guest.client.destroy();
    }
  });

  it('votes on a lobby swap across boards and clears affected wagers', async () => {
    const host = makeTrackedClient();
    const guest = makeTrackedClient();
    try {
      const code = await host.client.hostGame('Host', ['horror'], [], false, {}, 40);
      await guest.client.joinGame(code, 'Guest');
      await flush();
      const target = host.state.players[guest.myId].board.find(
        (text) => !host.state.players[host.myId].board.includes(text),
      );
      expect(target).toBeDefined();
      const index = guest.state.players[guest.myId].board.indexOf(target);
      await guest.client.setWager([index]);
      await flush();
      const poolSize = host.state.tropePool.length;
      await host.client.proposeCustomTrope('A lobby replacement', undefined, target, true);
      await flush();
      expect(guest.state.pendingClaim).toMatchObject({ kind: 'replace', replacementText: 'A lobby replacement' });
      expect(guest.state.players[guest.myId].board[index]).toBe(target);
      await guest.client.vote(guest.state.pendingClaim.claimId, true);
      await flush();
      for (const viewer of [host, guest]) {
        expect(viewer.state.tropePool).toHaveLength(poolSize);
        expect(viewer.state.tropePool).not.toContain(target);
        expect(viewer.state.players[guest.myId].board[index]).toBe('A lobby replacement');
        expect(viewer.state.players[guest.myId].wagered).not.toContain(index);
        expect(viewer.state.players[guest.myId].marked).not.toContain(index);
        expect(viewer.state.acceptedTropes).not.toContain('A lobby replacement');
      }
    } finally {
      host.client.destroy();
      guest.client.destroy();
    }
  });

  it('does not add a declined lobby trope', async () => {
    const host = makeTrackedClient();
    const guest = makeTrackedClient();
    try {
      const code = await host.client.hostGame('Host', ['horror'], [], false, {}, 40);
      await guest.client.joinGame(code, 'Guest');
      await flush();
      await guest.client.proposeCustomTrope('Declined lobby trope', undefined, undefined, true);
      await flush();
      await host.client.vote(host.state.pendingClaim.claimId, false);
      await flush();
      expect(host.state.tropePool).not.toContain('Declined lobby trope');
      expect(guest.state.claimHistory.at(-1)).toMatchObject({ text: 'Declined lobby trope', approved: false });
    } finally {
      host.client.destroy();
      guest.client.destroy();
    }
  });

  it('adds a solo lobby trope unmarked without a vote', async () => {
    const host = makeTrackedClient();
    try {
      await host.client.hostGame('Host', ['horror'], [], false, {}, 40);
      await flush();
      await host.client.proposeCustomTrope('Solo lobby trope', undefined, undefined, true);
      await flush();
      expect(host.state.pendingClaim).toBeNull();
      expect(host.state.tropePool).toContain('Solo lobby trope');
      expect(host.state.acceptedTropes).not.toContain('Solo lobby trope');
      expect(host.state.players[host.myId].marked).toEqual([]);
    } finally {
      host.client.destroy();
    }
  });

  it('explicitly rejects a lobby addition that another player has already added', async () => {
    const host = makeTrackedClient();
    try {
      await host.client.hostGame('Host', ['horror'], [], false, {}, 40);
      const state = structuredClone(host.state);
      const result = applyServerGameAction(state, host.myId, {
        t: 'proposeCustom',
        text: state.tropePool[0],
        poolOnly: true,
      });
      expect(result.state).toEqual(state);
      expect(result.messages).toContainEqual(
        expect.objectContaining({ t: 'proposalRejected', to: host.myId, message: expect.stringContaining('already') }),
      );
    } finally {
      host.client.destroy();
    }
  });

  it('sends permanent recommendations without modifying game state and requires confirmed delivery', async () => {
    const host = makeTrackedClient();
    try {
      await expect(host.client.recommendPermanentTropes('New trope', '', crypto.randomUUID(), 1)).rejects.toThrow(
        'Join a game',
      );
      const code = await host.client.hostGame('Host', ['horror'], [], false, {}, 25);
      await flush();
      const before = structuredClone(host.state);
      const submissionId = crypto.randomUUID();
      const request = vi.spyOn(host.client, '_relayRequest');
      await host.client.recommendPermanentTropes('New trope (horror): explanation and example.', '', submissionId, 1);
      expect(request).toHaveBeenCalledWith('recommend-tropes', {
        code,
        playerId: host.myId,
        text: 'New trope (horror): explanation and example.',
        submissionId,
        part: 1,
      });
      expect(host.state).toEqual(before);
      request.mockResolvedValueOnce({ sent: false });
      await expect(
        host.client.recommendPermanentTropes('Another trope', 'reply@example.com', submissionId, 2),
      ).rejects.toThrow('Could not confirm delivery');
    } finally {
      host.client.destroy();
    }
  });

  it('restores an account host on another client without a password and validates the recovered seat', async () => {
    const host = makeTrackedClient();
    const returning = makeTrackedClient();
    try {
      await host.client.supabase.auth.signInWithOtp({ email: 'host@example.com' });
      const code = await host.client.hostGame('Account host', ['horror'], [], false, {}, 25);
      await flush();
      const board = [...host.state.players[host.myId].board];
      await returning.client.supabase.auth.signInWithOtp({ email: 'host@example.com' });
      await returning.client.resumeHostedGame(code);
      await flush();
      expect(returning.myId).toBe(host.myId);
      expect(returning.state.accountHosted).toBe(true);
      expect(returning.state.players[returning.myId].board).toEqual(board);
      expect(GameClient.getSavedSession()).toMatchObject({ code, myId: host.myId });
      const request = vi.spyOn(returning.client, '_relayRequest');
      for (const response of [
        {},
        { state: { ...returning.state, code: 'BCDE' }, playerId: host.myId },
        { state: returning.state, playerId: 'pmissing' },
      ]) {
        request.mockResolvedValueOnce(response);
        await expect(returning.client.resumeHostedGame(code)).rejects.toThrow('Could not restore your host seat');
      }
    } finally {
      host.client.destroy();
      returning.client.destroy();
    }
  });

  it('replaces an accepted trope absent from the proposer board, unmarked, after majority approval', async () => {
    const host = makeTrackedClient();
    const guest = makeTrackedClient();
    try {
      const code = await host.client.hostGame('Host', ['horror'], [], false, {}, 40);
      await guest.client.joinGame(code, 'Guest');
      await flush();
      const originalBoard = [...host.state.players[host.myId].board];
      const target = host.state.players[guest.myId].board.find((text) => !originalBoard.includes(text));
      expect(target).toBeDefined();
      const index = guest.state.players[guest.myId].board.indexOf(target);
      await guest.client.setWager([index]);
      await host.client.startGame();
      await flush();
      await guest.client.toggleCall(target);
      await guest.client.claim(index);
      await flush();
      await host.client.vote(host.state.pendingClaim.claimId, true);
      await flush();
      expect(guest.state.acceptedTropes).toContain(target);
      expect(guest.state.players[guest.myId].marked).toContain(index);
      expect(host.state.acceptedCalls[target]).toEqual([expect.objectContaining({ id: guest.myId })]);
      const oldPool = [...host.state.tropePool];
      const replacementText = 'A custom couch scene';
      await host.client.proposeCustomTrope(replacementText, { note: 'After intermission' }, target);
      await flush();
      expect(host.state.pendingClaim).toMatchObject({ text: target, kind: 'replace', custom: true, replacementText });
      expect(host.state.tropePool).toEqual(oldPool);
      expect(host.state.players[guest.myId].board[index]).toBe(target);
      await guest.client.vote(guest.state.pendingClaim.claimId, true);
      await flush();
      for (const viewer of [host, guest]) {
        expect(viewer.state.tropePool).toEqual(oldPool.map((text) => (text === target ? replacementText : text)));
        expect(viewer.state.acceptedTropes).not.toContain(target);
        expect(viewer.state.acceptedTropes).not.toContain(replacementText);
        expect(viewer.state.players[guest.myId].board[index]).toBe(replacementText);
        expect(viewer.state.players[guest.myId].marked).not.toContain(index);
        expect(viewer.state.players[guest.myId].wagered).toEqual([]);
        expect(viewer.state.players[host.myId].board).toEqual(originalBoard);
        expect(viewer.state.acceptedCalls[target]).toBeUndefined();
        expect(viewer.state.acceptedTropeProposers[target]).toBeUndefined();
        expect(viewer.state.pendingReplacement).toBeFalsy();
        expect(viewer.state.claimHistory.at(-1)).toMatchObject({ text: target, replacementText, approved: true });
        expect(viewer.events).toContainEqual(
          expect.objectContaining({
            type: 'claimResolved',
            kind: 'replace',
            replacementText,
            approved: true,
            wagerFreed: viewer === guest,
          }),
        );
      }
      await guest.client.claim(index);
      await flush();
      await host.client.vote(host.state.pendingClaim.claimId, true);
      await flush();
      expect(host.state.acceptedTropes).toContain(replacementText);
      expect(host.state.players[guest.myId].marked).toContain(index);
    } finally {
      host.client.destroy();
      guest.client.destroy();
    }
  });

  it('leaves the pool and all boards unchanged when a custom replacement is rejected', async () => {
    const host = makeTrackedClient();
    const guest = makeTrackedClient();
    try {
      const code = await host.client.hostGame('Host', ['horror'], [], false, {}, 25);
      await guest.client.joinGame(code, 'Guest');
      await host.client.startGame();
      await flush();
      const before = structuredClone(host.state);
      const target = before.tropePool[0];
      await host.client.proposeCustomTrope('A rejected replacement', undefined, target);
      await flush();
      await guest.client.vote(host.state.pendingClaim.claimId, false, 'Keep the old trope');
      await flush();
      expect(host.state.tropePool).toEqual(before.tropePool);
      for (const id of Object.keys(before.players)) {
        expect(host.state.players[id].board).toEqual(before.players[id].board);
        expect(host.state.players[id].marked).toEqual(before.players[id].marked);
        expect(host.state.players[id].wagered).toEqual(before.players[id].wagered);
      }
      expect(guest.state.claimHistory.at(-1)).toMatchObject({
        replacementText: 'A rejected replacement',
        approved: false,
      });
      expect(guest.events).toContainEqual(
        expect.objectContaining({
          type: 'claimResolved',
          replacementText: 'A rejected replacement',
          approved: false,
        }),
      );
    } finally {
      host.client.destroy();
      guest.client.destroy();
    }
  });

  it('distinguishes queued custom swaps, merges identical proposals, and explicitly rejects stale targets and names', async () => {
    const host = makeTrackedClient();
    const guest = makeTrackedClient();
    try {
      const code = await host.client.hostGame('Host', ['horror'], [], false, {}, 25);
      await guest.client.joinGame(code, 'Guest');
      await host.client.startGame();
      await flush();
      const [first, target, otherTarget] = host.state.players[host.myId].board;
      await host.client.claim(1);
      await flush();
      await guest.client.vote(host.state.pendingClaim.claimId, true);
      await flush();
      await host.client.proposeAccept(first);
      await flush();
      await guest.client.proposeCustomTrope('Queued replacement A', undefined, target);
      await host.client.proposeCustomTrope('Queued replacement B', undefined, target);
      await guest.client.proposeCustomTrope('Queued replacement A', undefined, otherTarget);
      await host.client.proposeCustomTrope('Queued replacement A', undefined, target);
      await flush();
      expect(host.state.claimQueue).toHaveLength(3);
      expect(host.state.claimQueue[0].proposedBy).toEqual([guest.myId, host.myId]);
      await guest.client.vote(host.state.pendingClaim.claimId, true);
      await flush();
      expect(host.state.claimQueue).toEqual([]);
      expect(host.state.pendingClaim).toBeNull();
      expect(host.state.tropePool).toContain('Queued replacement A');
      expect(host.state.tropePool).not.toContain('Queued replacement B');
      expect(host.state.tropePool).not.toContain(target);
      expect(host.state.tropePool).toContain(otherTarget);
      expect(host.state.tropePool).toHaveLength(25);
      expect(host.state.acceptedTropes).not.toContain(target);
      expect(host.state.acceptedTropes).not.toContain('Queued replacement A');
      expect(host.events).toContainEqual(
        expect.objectContaining({
          type: 'proposalRejected',
          message: expect.stringContaining('no longer available'),
        }),
      );
      expect(guest.events).toContainEqual(
        expect.objectContaining({
          type: 'proposalRejected',
          message: expect.stringContaining('no longer available'),
        }),
      );
    } finally {
      host.client.destroy();
      guest.client.destroy();
    }
  });

  it('replaces a called trope immediately when solo, and preserves ordinary custom-claim behavior', async () => {
    const host = makeTrackedClient();
    try {
      await host.client.hostGame('Host', ['horror'], [], false, {}, 25);
      await host.client.startGame();
      await flush();
      const oldPool = [...host.state.tropePool];
      const target = host.state.players[host.myId].board[0];
      await host.client.toggleCall(target);
      await host.client.proposeCustomTrope('Solo replacement', undefined, target);
      await flush();
      expect(host.state.pendingClaim).toBeNull();
      expect(host.state.tropePool).toHaveLength(oldPool.length);
      expect(host.state.acceptedTropes).not.toContain('Solo replacement');
      expect(host.state.players[host.myId].marked).not.toContain(0);
      expect(host.state.calls[host.myId]).toBeUndefined();
      expect(host.state.callHistory[host.myId]).toContainEqual(
        expect.objectContaining({ text: target, status: 'replaced' }),
      );
      await host.client.proposeCustomTrope('Ordinary custom claim');
      await flush();
      expect(host.state.acceptedTropes).toContain('Ordinary custom claim');
      expect(host.state.tropePool).toHaveLength(oldPool.length + 1);
    } finally {
      host.client.destroy();
    }
  });

  it('removes an accepted mark and its bingo when swapping, and also replaces unused pool tropes', async () => {
    const host = makeTrackedClient();
    try {
      await host.client.hostGame('Host', ['horror'], [], false, {}, 40);
      const state = structuredClone(host.state);
      state.started = true;
      const player = state.players[host.myId];
      player.marked = [0, 1, 2, 3, 4];
      state.acceptedTropes = player.board.slice(0, 5);
      expect(getCompletedLines(player.marked)).toHaveLength(1);
      const result = applyServerGameAction(state, host.myId, {
        t: 'proposeCustom',
        text: 'Unmarked row replacement',
        replaceText: player.board[0],
      });
      expect(result.state.players[host.myId].marked).toEqual([1, 2, 3, 4]);
      expect(getCompletedLines(result.state.players[host.myId].marked)).toEqual([]);
      expect(result.state.acceptedTropes).not.toContain('Unmarked row replacement');
      const unused = state.tropePool.find((text) => !player.board.includes(text));
      expect(unused).toBeDefined();
      const unusedResult = applyServerGameAction(state, host.myId, {
        t: 'proposeCustom',
        text: 'Unused pool replacement',
        replaceText: unused,
      });
      expect(unusedResult.state.players[host.myId].board).toEqual(player.board);
      expect(unusedResult.state.players[host.myId].marked).toEqual(player.marked);
      expect(unusedResult.state.tropePool).toHaveLength(state.tropePool.length);
      expect(unusedResult.state.tropePool).toContain('Unused pool replacement');
      expect(unusedResult.state.tropePool).not.toContain(unused);
    } finally {
      host.client.destroy();
    }
  });

  it('rejects invalid custom replacements explicitly without partially changing the state', async () => {
    const host = makeTrackedClient();
    try {
      await host.client.hostGame('Host', ['horror'], [], false, {}, 25);
      const state = structuredClone(host.state);
      state.started = true;
      for (const action of [
        { text: 'New trope', replaceText: 'No longer in play' },
        { text: state.tropePool[1], replaceText: state.tropePool[0] },
        { text: 'FREE SPACE', replaceText: state.tropePool[0] },
        { text: 'New trope', replaceText: 'FREE SPACE' },
        { text: ' ', replaceText: state.tropePool[0] },
        { text: 'x'.repeat(61), replaceText: state.tropePool[0] },
        { text: 'New trope', replaceText: 3 },
      ]) {
        const result = applyServerGameAction(state, host.myId, { t: 'proposeCustom', ...action });
        expect(result.state).toEqual(state);
        expect(result.messages).toContainEqual(expect.objectContaining({ t: 'proposalRejected', to: host.myId }));
      }
      const ended = { ...state, gameOver: true };
      const result = applyServerGameAction(ended, host.myId, {
        t: 'proposeCustom',
        text: 'New trope',
        replaceText: state.tropePool[0],
      });
      expect(result.state).toEqual(ended);
      expect(result.messages).toContainEqual(expect.objectContaining({ t: 'proposalRejected', to: host.myId }));
    } finally {
      host.client.destroy();
    }
  });

  it('includes browsing evidence in the claim request without a preceding view request', async () => {
    const host = makeTrackedClient();
    try {
      await host.client.hostGame('Host', ['horror'], [], false, {}, 25);
      host.client.startGame();
      await flush();
      const publish = vi.spyOn(host.client, '_relayRequest');
      const text = host.state.players[host.myId].board[0];
      host.client.recordTropeView(text);
      host.client.claim(0);
      await flush();
      const requests = publish.mock.calls.filter(([operation]) => operation === 'publish');
      expect(requests).toHaveLength(1);
      expect(requests[0][1].message.viewBatch.texts).toEqual([text]);
      expect(host.state.superlativeStats[host.myId].views).toBe(1);
      expect(host.state.acceptedTropes).toContain(text);
      const batch = requests[0][1].message.viewBatch;
      const duplicate = applyServerGameAction(host.state, host.myId, { t: 'flushViews' }, batch);
      expect(duplicate.state.superlativeStats[host.myId].views).toBe(1);
    } finally {
      host.client.destroy();
    }
  });
  it('retries uncertain server actions with the same ID rather than applying a fresh action', async () => {
    const host = makeTrackedClient();
    try {
      await host.client.hostGame('Host', ['horror'], [], false, {}, 25);
      const original = host.client._relayRequest.bind(host.client);
      let attempts = 0;
      const seen = [];
      vi.spyOn(host.client, '_relayRequest').mockImplementation((operation, values) => {
        if (values?.message?.t === 'action') {
          seen.push(values.requestId);
          if (++attempts <= 3) {
            const error = new Error('Lost response');
            error.retryable = true;
            throw error;
          }
        }
        return original(operation, values);
      });
      await host.client._dispatch({ t: 'setWager', indices: [0] });
      await host.client._dispatch({ t: 'setWager', indices: [0] });
      await flush();
      expect(seen).toHaveLength(4);
      expect(new Set(seen).size).toBe(1);
      expect(host.state.players[host.myId].wagered).toEqual([0]);
    } finally {
      host.client.destroy();
    }
  });
  it('replicates explicit readiness and clears it on wager changes and reset', async () => {
    const host = makeTrackedClient();
    const guest = makeTrackedClient();
    try {
      const code = await host.client.hostGame('Host', ['horror'], [], false, {}, 25);
      await guest.client.joinGame(code, 'Guest');
      await flush();
      await guest.client.setReady(true);
      await flush();
      expect(host.state.players[guest.myId].ready).toBe(true);
      expect(host.state.players[guest.myId].wagered).toEqual([]);
      expect(GameClient.getSavedSnapshot(code).state.players[guest.myId].ready).toBe(true);
      await guest.client.setWager([]);
      await flush();
      expect(host.state.players[guest.myId].ready).toBe(true);
      await guest.client.setWager([0]);
      await flush();
      expect(host.state.players[guest.myId].ready).toBe(false);
      await guest.client.setReady(true);
      await flush();
      await host.client.setReady(true);
      await flush();
      host.client.updateMovie({ title: 'Different pre-game movie' });
      await flush();
      expect(Object.values(host.state.players).every((player) => player.ready === false)).toBe(true);
      await guest.client.setReady(true);
      await flush();
      host.client.startGame();
      await flush();
      expect(host.state.started).toBe(true);
      await guest.client.setReady(false);
      await flush();
      expect(host.state.players[guest.myId].ready).toBe(true);
      host.client.resetGame(['horror'], [], false, {}, 25);
      await flush();
      expect(Object.values(host.state.players).every((player) => player.ready === false)).toBe(true);
    } finally {
      host.client.destroy();
      guest.client.destroy();
    }
  });

  it('records all voters, including disagreement, for completed-vote catch-up', async () => {
    const players = Array.from({ length: 4 }, makeTrackedClient);
    const [host, first, second, last] = players;
    try {
      const code = await host.client.hostGame('Host', ['horror'], [], false, {}, 25);
      for (const [index, guest] of players.slice(1).entries()) await guest.client.joinGame(code, `Guest ${index}`);
      host.client.startGame();
      await flush();
      await host.client.claim(0);
      await flush();
      const claimId = host.state.pendingClaim.claimId;
      await first.client.vote(claimId, true);
      await second.client.vote(claimId, true);
      await flush();
      expect(host.state.claimHistory.at(-1)).toMatchObject({
        approved: true,
        voterIds: expect.arrayContaining([host.myId, first.myId, second.myId]),
        participantIds: expect.arrayContaining(players.map((player) => player.myId)),
      });
      expect(host.state.claimHistory.at(-1).voterIds).not.toContain(last.myId);
      await host.client.claim(1);
      await flush();
      const nextId = host.state.pendingClaim.claimId;
      await last.client.vote(nextId, false);
      await first.client.vote(nextId, true);
      await second.client.vote(nextId, true);
      await flush();
      expect(host.state.claimHistory.at(-1).voterIds).toContain(last.myId);
      expect(last.state.claimHistory).toEqual(host.state.claimHistory);
    } finally {
      players.forEach((player) => player.client.destroy());
    }
  });

  it.each([25, 30, 40, 50, 60])('creates a game with exactly %i unique tropes and 25-space boards', async (count) => {
    const host = makeTrackedClient();
    try {
      await host.client.hostGame('Host', ['horror'], [], false, {}, count);
      expect(host.state.totalTropes).toBe(count);
      expect(host.state.tropePool).toHaveLength(count);
      expect(new Set(host.state.tropePool).size).toBe(count);
      expect(host.state.players[host.myId].board).toHaveLength(25);
    } finally {
      host.client.destroy();
    }
  });

  beforeEach(() => {
    resetFakeSupabase();
    sessionStorage.clear();
    localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('retries a transient missing Realtime messages partition while hosting', async () => {
    const host = makeTrackedClient();
    const createChannel = host.client.supabase.channel.bind(host.client.supabase);
    let attempts = 0;
    vi.spyOn(host.client.supabase, 'channel').mockImplementation((...args) => {
      const channel = createChannel(...args);
      const subscribe = channel.subscribe.bind(channel);
      channel.subscribe = (callback) => {
        attempts += 1;
        if (attempts === 1) {
          queueMicrotask(() =>
            callback(
              'CHANNEL_ERROR',
              new Error('MissingPartition: Realtime was unable to find the expected messages partition'),
            ),
          );
          return channel;
        }
        return subscribe(callback);
      };
      return channel;
    });

    try {
      await host.client.hostGame('Host', ['horror'], [], false, {}, 25);

      expect(attempts).toBe(2);
      expect(host.client.isHost()).toBe(true);
    } finally {
      host.client.destroy();
    }
  });

  it('preserves the host reconnect session when Realtime keeps reporting a missing partition', async () => {
    const host = makeTrackedClient();
    const createChannel = host.client.supabase.channel.bind(host.client.supabase);
    let attempts = 0;
    vi.spyOn(host.client.supabase, 'channel').mockImplementation((...args) => {
      const channel = createChannel(...args);
      channel.subscribe = (callback) => {
        attempts += 1;
        queueMicrotask(() =>
          callback(
            'CHANNEL_ERROR',
            new Error('MissingPartition: Realtime was unable to find the expected messages partition'),
          ),
        );
        return channel;
      };
      return channel;
    });

    try {
      await expect(host.client.hostGame('Host', ['horror'], [], false, {}, 25)).rejects.toThrow(
        /Check your project's Realtime service and logs.*host seat was saved; use Reconnect/,
      );

      expect(attempts).toBe(3);
      expect(GameClient.getSavedSession()).toMatchObject({ name: 'Host' });
    } finally {
      host.client.destroy();
    }
  });

  it('fully recovers an apparently connected seat immediately', async () => {
    const host = makeTrackedClient();
    const source = makeTrackedClient();
    const target = makeTrackedClient();
    try {
      const code = await host.client.hostGame('Host', ['horror'], [], false, {}, 25);
      await source.client.joinGame(code, 'Original player');
      await target.client.joinGame(code, 'Temporary player');
      source.client.changeAvatar('🍿');
      source.client.setWager([0, 1]);
      await flush();
      host.client.startGame();
      await flush();
      const original = structuredClone(host.state.players[source.myId]);
      await host.client.requestBoardRecovery(target.myId, source.myId, 0);
      await flush();
      expect(host.state.players[target.myId]).toMatchObject({
        name: original.name,
        avatar: original.avatar,
        board: original.board,
        marked: original.marked,
        wagered: original.wagered,
      });
      expect(host.state.players[source.myId]).toBeUndefined();
      expect(target.state.players[target.myId].name).toBe('Original player');
      expect(source.events).toContainEqual(
        expect.objectContaining({ type: 'kicked', reason: 'Your player session was recovered on another device.' }),
      );
      expect(host.state.pendingBoardRecovery).toBeNull();
    } finally {
      host.client.destroy();
      source.client.destroy();
      target.client.destroy();
    }
  });

  it.each([10, 30, 300])(
    'gives the challenged seat a %s-second deadline and source-only cancellation',
    async (timeoutSeconds) => {
      const host = makeTrackedClient();
      const source = makeTrackedClient();
      const target = makeTrackedClient();
      try {
        const code = await host.client.hostGame('Host', ['horror'], [], false, {}, 25);
        await source.client.joinGame(code, 'Original');
        await target.client.joinGame(code, 'New device');
        host.client.startGame();
        await flush();
        const createdAt = Date.now();
        await host.client.requestBoardRecovery(target.myId, source.myId, timeoutSeconds);
        await flush();
        const request = host.state.pendingBoardRecovery;
        expect(request.expiresAt).toBeGreaterThanOrEqual(createdAt + timeoutSeconds * 1000);
        target.client.respondToBoardRecovery(request.id);
        await flush();
        expect(host.state.pendingBoardRecovery).not.toBeNull();
        source.client.respondToBoardRecovery(request.id);
        await flush();
        expect(host.state.pendingBoardRecovery).toBeNull();
        expect(Object.keys(host.state.players)).toHaveLength(3);
        expect(host.state.players[target.myId].name).toBe('New device');
      } finally {
        host.client.destroy();
        source.client.destroy();
        target.client.destroy();
      }
    },
  );

  it.each([10, 30, 300])(
    'completes the full recovery at the %s-second shared deadline, not before it',
    async (timeoutSeconds) => {
      const host = makeTrackedClient();
      const source = makeTrackedClient();
      const target = makeTrackedClient();
      try {
        const code = await host.client.hostGame('Host', ['horror'], [], false, {}, 25);
        await source.client.joinGame(code, 'Original');
        await target.client.joinGame(code, 'Replacement');
        host.client.startGame();
        await flush();
        const snapshot = structuredClone(host.state);
        const explored = snapshot.players[source.myId].board[0];
        snapshot.callStats = { [source.myId]: { made: 4, correct: 2 }, [target.myId]: { made: 20, correct: 10 } };
        snapshot.superlativeStats = {
          [source.myId]: { acceptedProposals: 5, viewedTropes: [explored] },
          [target.myId]: { acceptedProposals: 20, viewedTropes: [snapshot.players[target.myId].board[1]] },
        };
        snapshot.marathon = {
          watches: [
            {
              players: [
                { id: source.myId, name: 'Original', tropes: 7 },
                { id: target.myId, name: 'Replacement', tropes: 1 },
              ],
            },
          ],
        };
        host.client.destroy();
        source.client.destroy();
        target.client.destroy();
        const pending = applyServerGameAction(snapshot, host.myId, {
          t: 'requestBoardRecovery',
          sourceId: source.myId,
          targetId: target.myId,
          timeoutSeconds,
        }).state;
        const deadline = pending.pendingBoardRecovery.expiresAt;
        const clock = vi.spyOn(Date, 'now').mockReturnValue(deadline - 1);
        expect(
          applyServerGameAction(pending, host.myId, { t: 'settleClaim' }).state.players[source.myId],
        ).toBeDefined();
        clock.mockReturnValue(deadline);
        const restored = applyServerGameAction(pending, host.myId, { t: 'settleClaim' }).state;
        expect(restored.players[source.myId]).toBeUndefined();
        expect(restored.players[target.myId].name).toBe('Original');
        expect(restored.callStats[target.myId]).toEqual({ made: 4, correct: 2 });
        expect(restored.superlativeStats[target.myId]).toEqual({ acceptedProposals: 5, viewedTropes: [explored] });
        expect(restored.marathon.watches[0].players).toEqual([{ id: target.myId, name: 'Original', tropes: 7 }]);
        expect(restored.pendingBoardRecovery).toBeNull();
      } finally {
        host.client.destroy();
        source.client.destroy();
        target.client.destroy();
      }
    },
  );

  it('requires host authorization and permits the initiating host to cancel recovery', async () => {
    const host = makeTrackedClient();
    const source = makeTrackedClient();
    const target = makeTrackedClient();
    try {
      const code = await host.client.hostGame('Host', ['horror'], [], false, {}, 25);
      await source.client.joinGame(code, 'Original');
      await target.client.joinGame(code, 'Replacement');
      host.client.startGame();
      await flush();
      await expect(
        source.client._relayRequest('publish', {
          code,
          playerId: source.myId,
          message: {
            t: 'action',
            action: { t: 'requestBoardRecovery', sourceId: host.myId, targetId: target.myId, timeoutSeconds: 0 },
          },
        }),
      ).rejects.toThrow('Host authorization');
      await host.client.requestBoardRecovery(target.myId, host.myId, 0);
      await flush();
      expect(host.state.pendingBoardRecovery).toBeUndefined();
      await host.client.requestBoardRecovery(target.myId, source.myId, 20);
      await flush();
      expect(host.state.pendingBoardRecovery).toBeUndefined();
      await host.client.requestBoardRecovery(target.myId, source.myId, 300);
      await flush();
      const request = host.state.pendingBoardRecovery;
      host.client.claim(0);
      await flush();
      expect(host.state.pendingClaim).toBeFalsy();
      expect(host.events).toContainEqual(
        expect.objectContaining({
          type: 'proposalRejected',
          message: 'A player recovery is in progress. Try again after it finishes.',
        }),
      );
      await host.client.cancelBoardRecovery(request.id);
      await flush();
      expect(host.state.pendingBoardRecovery).toBeNull();
      expect(Object.keys(host.state.players)).toHaveLength(3);
    } finally {
      host.client.destroy();
      source.client.destroy();
      target.client.destroy();
    }
  });

  it('does not delay a claim behind a slow reaction', async () => {
    const host = makeTrackedClient();
    let release;
    const delayed = new Promise((resolve) => {
      release = resolve;
    });
    try {
      await host.client.hostGame('Host', ['horror'], [], false, {}, 25);
      host.client.startGame();
      await flush();
      const original = host.client._relayRequest.bind(host.client);
      vi.spyOn(host.client, '_relayRequest').mockImplementation(async (operation, values) => {
        if (values?.message?.t === 'reaction') await delayed;
        return original(operation, values);
      });
      host.client.sendReaction('😂');
      await flush(2);
      const text = host.state.players[host.myId].board[0];
      host.client.claim(0);
      await flush();
      expect(host.state.acceptedTropes).toContain(text);
    } finally {
      release();
      await flush();
      host.client.destroy();
    }
  });

  it('accepts solo claims immediately', async () => {
    const host = makeTrackedClient();
    try {
      await host.client.hostGame('Solo host', ['horror'], [], false, {}, 25);
      host.client.startGame();
      await flush();
      const text = host.state.players[host.myId].board[0];
      host.client.claim(0);
      await flush();
      expect(host.state.acceptedTropes).toContain(text);
      expect(host.state.pendingClaim).toBeNull();
    } finally {
      host.client.destroy();
    }
  });

  it('keeps a joining guest alive before subscription acknowledgment', async () => {
    const host = makeTrackedClient();
    const guest = makeTrackedClient();
    try {
      const code = await host.client.hostGame('Host', ['horror'], [], false, {}, 25);
      const channel = guest.client.supabase.channel.bind(guest.client.supabase);
      vi.spyOn(guest.client.supabase, 'channel').mockImplementation((...args) => {
        const subscription = channel(...args);
        const subscribe = subscription.subscribe.bind(subscription);
        subscription.subscribe = (callback) =>
          subscribe(async (status, error) => {
            if (status === 'SUBSCRIBED') {
              await host.client._send({ t: 'state', state: host.client.state });
              await flush();
            }
            callback(status, error);
          });
        return subscription;
      });
      await guest.client.joinGame(code, 'Guest');
      await flush();
      expect(guest.events.some((event) => event.type === 'kicked')).toBe(false);
      expect(guest.client._destroyed).toBeFalsy();
      expect(guest.state.players[guest.myId].name).toBe('Guest');
      expect(Object.keys(host.state.players)).toHaveLength(2);
      expect(guest.client._pendingJoin).toBeNull();
    } finally {
      host.client.destroy();
      guest.client.destroy();
    }
  });

  it('clears the pending join when subscription fails', async () => {
    const host = makeTrackedClient();
    const guest = makeTrackedClient();
    try {
      const code = await host.client.hostGame('Host', ['horror'], [], false, {}, 25);
      vi.spyOn(guest.client, '_connectChannel').mockRejectedValue(new Error('Subscription failed'));
      await expect(guest.client.joinGame(code, 'Guest')).rejects.toThrow('Subscription failed');
      expect(guest.client._pendingJoin).toBeNull();
    } finally {
      host.client.destroy();
      guest.client.destroy();
    }
  });

  it('finishes a pre-game join from the committed server state if the welcome broadcast is missed', async () => {
    const host = makeTrackedClient();
    const code = await host.client.hostGame('Host', ['horror'], [], false, {}, 25);
    const guest = makeTrackedClient();
    guest.client.joinLifecycle.options.joinStatusPollIntervalMs = 1;
    const onMessage = guest.client._onMessage.bind(guest.client);
    vi.spyOn(guest.client, '_onMessage').mockImplementation((message) => {
      if (message.t === 'welcome' || message.t === 'state') return;
      onMessage(message);
    });

    try {
      await expect(guest.client.joinGame(code, 'Guest')).resolves.toEqual({ needsChoice: false });
      expect(guest.state.players[guest.myId].name).toBe('Guest');
      expect(guest.client._pendingJoin).toBeNull();
    } finally {
      host.client.destroy();
      guest.client.destroy();
    }
  });

  it.each(['host', 'guest'])("counts the %s proposer's automatic approval", async (proposerRole) => {
    const host = makeTrackedClient();
    const guest = makeTrackedClient();
    try {
      const code = await host.client.hostGame('Host', ['horror'], [], false, {}, 25);
      await guest.client.joinGame(code, 'Guest');
      host.client.startGame();
      await flush();
      const proposer = proposerRole === 'host' ? host : guest;
      const voter = proposerRole === 'host' ? guest : host;
      const text = proposer.state.players[proposer.myId].board[0];
      proposer.client.claim(0);
      await flush();
      expect(host.state.pendingClaim).toMatchObject({
        byId: proposer.myId,
        totalPlayers: 2,
        votes: { [proposer.myId]: true },
      });
      voter.client.vote(host.state.pendingClaim.claimId, true);
      await flush();
      for (const participant of [host, guest]) {
        expect(participant.state.pendingClaim).toBeNull();
        expect(participant.state.acceptedTropes).toContain(text);
      }
    } finally {
      host.client.destroy();
      guest.client.destroy();
    }
  });

  it.each([
    { genres: ['horror'], freeSpace: false, totalTropes: 25 },
    { genres: ['comedy', 'romance'], freeSpace: true, totalTropes: 40 },
    { genres: ['sci-fi', 'thriller', 'drama'], freeSpace: false, totalTropes: 60 },
  ])(
    'plays with ten concurrent players: $genres, free space $freeSpace',
    async ({ genres, freeSpace, totalTropes }) => {
      const players = Array.from({ length: 10 }, () => makeTrackedClient());
      const host = players[0];
      try {
        const code = await host.client.hostGame('Player 1', genres, [], freeSpace, {}, totalTropes);
        await Promise.all(players.slice(1).map((player, index) => player.client.joinGame(code, `Player ${index + 2}`)));
        await flush(20);
        for (const player of players) {
          expect(Object.keys(player.state.players)).toHaveLength(10);
          expect(new Set(player.state.seatOrder).size).toBe(10);
        }
        players.forEach((player) => player.client.setWager([0, 1, 2, 3, 4, 4, 12, 30, -1]));
        await Promise.all(players.map((player) => player.client._actionQueue));
        await flush(20);
        host.client.startGame();
        await host.client._actionQueue;
        await flush(20);
        const text = host.state.players[host.myId].board[0];
        host.client.claim(0, { note: 'Ten-player test scene', timestamp: '01:23' });
        await flush();
        const claimId = host.state.pendingClaim.claimId;
        players.slice(1, 5).forEach((player) => player.client.vote(claimId, true));
        await Promise.all(players.slice(1, 5).map((player) => player.client._actionQueue));
        await flush();
        expect(host.state.pendingClaim).not.toBeNull();
        players[5].client.vote(claimId, true);
        await players[5].client._actionQueue;
        await flush(20);
        for (const player of players) {
          expect(player.state.acceptedTropes).toContain(text);
          expect(player.state.pendingClaim).toBeNull();
          expect(player.state).toEqual(host.state);
          const seat = player.state.players[player.myId];
          expect(seat.wagered).toHaveLength(5);
          expect(new Set(seat.wagered).size).toBe(5);
          if (freeSpace) expect(seat.wagered).not.toContain(12);
          const index = seat.board.indexOf(text);
          if (index !== -1) expect(seat.marked).toContain(index);
        }
      } finally {
        players.forEach((player) => player.client.destroy());
      }
    },
  );

  it('hosts a new game with the host seated as player 0', async () => {
    const host = makeTrackedClient();
    const code = await host.client.hostGame('Alice', ['horror'], [], false, { horror: 50 }, 25);

    expect(code).toMatch(/^[A-Z0-9]{4}$/);
    expect(host.state.started).toBe(false);
    expect(host.state.gameOver).toBe(false);
    expect(Object.values(host.state.players)).toHaveLength(1);
    expect(host.state.players[host.myId].name).toBe('Alice');
    expect(host.state.players[host.myId].seat).toBe(0);
    expect(host.state.players[host.myId].board).toHaveLength(25);
  });

  it('exercises player tools, queues, host controls, recovery and repeated watches with ten players', async () => {
    const players = Array.from({ length: 10 }, () => makeTrackedClient());
    const host = players[0];
    const settle = async () => {
      await Promise.all(players.map((player) => player.client._actionQueue));
      await Promise.all(players.map((player) => player.client._publishQueue));
      await flush(16);
    };
    const approve = async () => {
      const claim = players.find((player) => !player.client._destroyed)?.state.pendingClaim;
      expect(claim).not.toBeNull();
      players
        .filter((player) => !player.client._destroyed && player.myId !== claim.byId)
        .forEach((player) => player.client.vote(claim.claimId, true));
      await settle();
    };
    const converge = () => {
      const active = players.filter((player) => !player.client._destroyed);
      active.forEach((player) => expect(player.state).toEqual(active[0].state));
    };
    try {
      const code = await host.client.hostGame(
        'Player 1',
        ['horror', 'comedy'],
        [],
        false,
        {},
        50,
        ['A ten-player custom scene'],
        {},
        {},
        { title: 'Manual test movie', poster: null },
        'xy',
      );
      await Promise.all(players.slice(1).map((player, index) => player.client.joinGame(code, `Player ${index + 2}`)));
      await settle();
      players.forEach((player) => {
        player.client.setWager([0, 1, 2, 3, 4]);
        player.client.changeName(`Viewer ${players.indexOf(player) + 1}`);
        player.client.changeAvatar('🍿');
        player.client.recordTropeView(player.state.players[player.myId].board[0]);
        player.client.sendReaction('😂');
      });
      await settle();
      converge();
      players.forEach((player) => expect(player.events.filter((event) => event.type === 'reaction')).toHaveLength(10));
      host.client.startGame();
      await settle();
      players.forEach((player) => player.client.toggleCall(player.state.players[player.myId].board[0]));
      await settle();
      const text = host.state.players[host.myId].board[0];
      host.client.claim(0, { note: 'Opening scene', timestamp: 'Around the halfway point' });
      await settle();
      expect(host.state.pendingClaim.sceneContexts[0]).toMatchObject({
        note: 'Opening scene',
        timestamp: 'Around the halfway point',
      });
      await approve();
      expect(host.state.acceptedCalls[text].some((caller) => caller.id === host.myId)).toBe(true);
      expect(host.state.callHistory[host.myId][0].status).toBe('scored');
      expect(host.state.claimHistory.at(-1).sceneContexts[0]).toMatchObject({
        note: 'Opening scene',
        timestamp: 'Around the halfway point',
      });
      players[1].client.challengeTrope(text);
      await settle();
      const tiedClaim = host.state.pendingClaim;
      const others = players.filter((player) => player.myId !== tiedClaim.byId);
      others.forEach((player, index) => player.client.vote(tiedClaim.claimId, index < 4, 'Not on screen'));
      await settle();
      expect(host.state.acceptedTropes).toContain(text);
      expect(host.state.claimHistory.at(-1)).toMatchObject({ approved: false, reasons: { 'Not on screen': 5 } });
      players[1].client.challengeTrope(text);
      await settle();
      await approve();
      expect(host.state.acceptedTropes).not.toContain(text);
      const observations = host.state.tropePool.filter((trope) => trope !== text).slice(0, 10);
      players.forEach((player, index) => player.client.proposeAccept(observations[index], { timestamp: '01:23' }));
      await settle();
      expect(host.state.claimQueue).toHaveLength(9);
      const queueItem = host.state.claimQueue.find((entry) => entry.byId === players[9].myId);
      players[2].client.withdrawQueuedClaim(queueItem.id);
      await settle();
      expect(host.state.claimQueue).toHaveLength(9);
      players[9].client.withdrawQueuedClaim(queueItem.id);
      await settle();
      expect(host.state.claimQueue).toHaveLength(8);
      while (host.state.pendingClaim) await approve();
      expect(host.state.claimQueue).toEqual([]);
      const duplicateText = host.state.tropePool.find((trope) => !host.state.acceptedTropes.includes(trope));
      players.forEach((player) => player.client.proposeAccept(duplicateText));
      await settle();
      expect(host.state.acceptedTropes).toContain(duplicateText);
      expect(host.state.acceptedTropeProposers[duplicateText].length).toBeGreaterThanOrEqual(6);
      players[3].client.proposeCustomTrope('A new ten-player observation', { note: 'A later scene' });
      await settle();
      await approve();
      expect(host.state.tropePool).toContain('A new ten-player observation');
      expect(host.state.acceptedTropes).toContain('A new ten-player observation');
      const replacementText = host.state.tropePool.find((trope) => !host.state.acceptedTropes.includes(trope));
      players[4].client.proposeReplace(replacementText, 'sci-fi', 'general');
      await settle();
      await approve();
      const replacement = host.state.pendingReplacement;
      expect(replacement).not.toBeNull();
      players[5].client.chooseReplacement(replacement.candidates[0]);
      await settle();
      expect(host.state.pendingReplacement).not.toBeNull();
      players[4].client.cycleReplacement();
      await settle();
      const selected = host.state.pendingReplacement;
      players[4].client.chooseReplacement(selected.candidates[selected.index]);
      await settle();
      expect(host.state.pendingReplacement).toBeNull();
      expect(host.state.tropePool).toContain(selected.candidates[selected.index]);
      const wagerer = players[6];
      const seat = host.state.players[wagerer.myId];
      const addIndex = seat.board.findIndex(
        (trope, index) => !seat.wagered.includes(index) && !seat.marked.includes(index),
      );
      const removeIndex = seat.wagered[0];
      wagerer.client.proposeWagerChange([addIndex], [removeIndex]);
      await settle();
      await approve();
      expect(host.state.players[wagerer.myId].wagered).toContain(addIndex);
      expect(host.state.players[wagerer.myId].wagered).not.toContain(removeIndex);
      players[7].client.proposeBoardSwap();
      await settle();
      await approve();
      expect(host.state.players[players[7].myId].board).toHaveLength(25);
      expect(host.state.players[players[7].myId].wagered).toEqual([]);
      host.client.proposeProfileChange(players[8].myId, 'Proposed viewer', '🎬');
      await settle();
      players[8].client.respondToProfileChange(false);
      await settle();
      expect(host.state.players[players[8].myId].name).toBe('Viewer 9');
      host.client.proposeProfileChange(players[8].myId, 'Proposed viewer', '🎬');
      await settle();
      players[8].client.respondToProfileChange(true);
      await settle();
      expect(host.state.players[players[8].myId]).toMatchObject({ name: 'Proposed viewer', avatar: '🎬' });
      host.client.addHost(players[1].myId);
      await settle();
      expect(players[1].client.isHost()).toBe(true);
      players[1].client.resignHost();
      await settle();
      expect(players[1].client.isHost()).toBe(false);
      host.client.updateMovie({ title: 'A new manual title', poster: null });
      host.client.updateSessionLifetime(true, 168);
      await settle();
      expect(host.state.movie.title).toBe('A new manual title');
      expect(host.state.sessionLifetimeHours).toBe(168);
      converge();
      host.client.declareGameOver();
      await settle();
      players[2].client.proposeAccept(text);
      await settle();
      expect(host.state.pendingClaim).toBeNull();
      players.forEach((player) => expect(player.events.some((event) => event.type === 'gameOver')).toBe(true));
      host.client.resumeGame();
      await settle();
      expect(host.state.gameOver).toBe(false);
      host.client.resetGame(['comedy', 'romance'], [], true, {}, 40, ['Second watch custom scene']);
      await settle();
      expect(host.state.marathon.watches).toHaveLength(1);
      expect(host.state.acceptedTropes).toEqual([]);
      expect(host.state.calls).toEqual({});
      expect(Object.keys(host.state.players)).toHaveLength(10);
      host.client.startGame();
      await settle();
      host.client.destroy();
      setFakePlayerLastSeen(code, host.myId, Date.now() - 120_001);
      players[2].client.claim(0);
      await settle();
      await approve();
      const progress = players[2].state.acceptedTropes[0];
      expect(progress).toBeTruthy();
      const recovered = makeTrackedClient();
      players.push(recovered);
      await recovered.client.joinGame(code, 'Recovered host', 'xy');
      await settle();
      expect(recovered.myId).toBe(host.myId);
      expect(recovered.state.acceptedTropes).toContain(progress);
      expect(recovered.client.isHost()).toBe(true);
      converge();
      expect(players.filter((player) => !player.client._destroyed)).toHaveLength(10);
      const awards = getPlayerSuperlatives(Object.values(recovered.state.players), recovered.state);
      players
        .filter((player) => !player.client._destroyed)
        .forEach((player) => {
          expect(getPlayerSuperlatives(Object.values(player.state.players), player.state)).toEqual(awards);
        });
    } finally {
      players.forEach((player) => player.client.destroy());
    }
  }, 20_000);

  it('runs gameplay on a stored snapshot without an active host or host privileges', async () => {
    const host = makeTrackedClient();
    const code = await host.client.hostGame('Alice', ['horror'], [], false, { horror: 50 }, 25);
    const guest = makeTrackedClient();
    await guest.client.joinGame(code, 'Bob');
    await flush();
    const snapshot = structuredClone(host.state);
    snapshot.started = true;
    snapshot.players[host.myId].connected = false;
    host.client.destroy();
    guest.client.destroy();
    const text = snapshot.players[guest.myId].board[0];
    const result = applyServerGameAction(snapshot, guest.myId, { t: 'claim', index: 0 });
    expect(result.state.acceptedTropes).toContain(text);
    expect(result.state.hostIds).toEqual([host.myId]);
    expect(result.messages).toContainEqual(expect.objectContaining({ t: 'resolved', approved: true }));
    expect(snapshot.acceptedTropes).not.toContain(text);
    expect(() => applyServerGameAction(snapshot, guest.myId, { t: 'reset' })).toThrow();
  });

  it('completes replacement selection through the server action adapter', async () => {
    const host = makeTrackedClient();
    await host.client.hostGame('Alice', ['horror'], [], false, { horror: 50 }, 40);
    const snapshot = structuredClone(host.state);
    const player = snapshot.players[host.myId];
    const oldText = player.board[0];
    const newText = snapshot.tropePool.find((text) => !player.board.includes(text));
    snapshot.pendingReplacement = {
      replacementId: 'replacement-1',
      byId: host.myId,
      oldText,
      genre: 'horror',
      subgenre: 'general',
      candidates: [newText],
      index: 0,
      affectedIds: [host.myId],
    };

    const result = applyServerGameAction(snapshot, host.myId, { t: 'chooseReplacement', text: newText });

    expect(result.state.pendingReplacement).toBeNull();
    expect(result.state.players[host.myId].board[0]).toBe(newText);
    expect(result.messages).toContainEqual({ t: 'replacementResolved', wagerFreedIds: [] });
    host.client.destroy();
  });

  it('handles ten-player queue saturation, immutable votes, board recovery and code rotation', async () => {
    const players = Array.from({ length: 10 }, () => makeTrackedClient());
    const host = players[0];
    const settle = async () => {
      await Promise.all(players.map((player) => player.client._actionQueue));
      await Promise.all(players.map((player) => player.client._publishQueue));
      await flush(20);
    };
    try {
      const code = await host.client.hostGame('Host', ['horror'], [], false, {}, 25);
      await Promise.all(players.slice(1).map((player, index) => player.client.joinGame(code, `Viewer ${index + 2}`)));
      host.client.startGame();
      await settle();
      host.client.claim(0);
      await settle();
      const claimId = host.state.pendingClaim.claimId;
      players[1].client.vote(claimId, true);
      players[1].client.vote(claimId, false, 'Not on screen');
      await settle();
      expect(host.state.pendingClaim.votes[players[1].myId]).toBe(true);
      expect(host.state.pendingClaim.disagreeRationaleCounts || {}).toEqual({});
      players.forEach((player, index) => {
        for (let count = 0; count < 6; count++) player.client.proposeCustomTrope(`Queue test ${index}-${count}`);
      });
      await settle();
      expect(host.state.claimQueue).toHaveLength(30);
      for (const player of players) {
        expect(host.state.claimQueue.filter((entry) => entry.byId === player.myId).length).toBeLessThanOrEqual(5);
      }
      expect(
        players.flatMap((player) => player.events).filter((event) => event.type === 'proposalRejected').length,
      ).toBeGreaterThan(0);
      host.client.resetGame(['horror'], [], false, {}, 25);
      await settle();
      expect(host.state.claimQueue).toEqual([]);
      expect(host.state.pendingClaim).toBeNull();
      host.client.startGame();
      await settle();
      const source = players[9];
      const board = [...host.state.players[source.myId].board];
      source.client.destroy();
      setFakePlayerLastSeen(code, source.myId, Date.now() - 120_001);
      for (const player of players.filter((entry) => !entry.client._destroyed)) {
        clearTimeout(player.client._pendingDisconnects.get(source.myId));
        player.client._pendingDisconnects.delete(source.myId);
        player.client._markDisconnected(source.myId);
      }
      await settle();
      await host.client._dispatch({ t: 'settleClaim' });
      const replacement = makeTrackedClient();
      players.push(replacement);
      const joinChoice = await replacement.client.joinGame(code, 'New device');
      expect(joinChoice).toMatchObject({ needsChoice: true, allowNew: true });
      expect(await replacement.client.confirmNewJoin(joinChoice.name)).toEqual({ needsApproval: true });
      await settle();
      host.client.approveJoinRequest();
      await settle();
      await waitForRelayEvent(replacement, 'joinApproved');
      host.client.restoreDisconnectedBoard(replacement.myId, source.myId);
      await settle();
      expect(host.state.players[replacement.myId].board).toEqual(board);
      expect(host.state.players[source.myId]).toBeUndefined();
      expect(Object.keys(host.state.players)).toHaveLength(10);
      host.client.kickPlayer(replacement.myId);
      await settle();
      const rotatedCode = host.state.code;
      expect(rotatedCode).not.toBe(code);
      expect(replacement.events.some((event) => event.type === 'kicked')).toBe(true);
      for (const player of players.filter((entry) => !entry.client._destroyed)) {
        expect(player.state.code).toBe(rotatedCode);
        expect(player.state.players[replacement.myId]).toBeUndefined();
      }
      const newcomer = makeTrackedClient();
      players.push(newcomer);
      await expect(newcomer.client.joinGame(code, 'Old-code join')).rejects.toThrow();
      expect(await newcomer.client.joinGame(rotatedCode, 'New viewer')).toEqual({ needsApproval: true });
      await settle();
      host.client.approveJoinRequest();
      await settle();
      await waitForRelayEvent(newcomer, 'joinApproved');
      expect(Object.keys(host.state.players)).toHaveLength(10);
      const offline = players[3];
      offline.client.channel.simulateDrop();
      offline.client.changeName('Queued offline name');
      const called = offline.state.players[offline.myId].board[0];
      offline.client.toggleCall(called);
      offline.client.toggleCall(called);
      expect(offline.events.some((event) => event.type === 'actionQueued')).toBe(true);
      offline.client.retryReconnect();
      await settle();
      expect(host.state.players[offline.myId].name).toBe('Queued offline name');
      expect(host.state.calls[offline.myId]).toBe(called);
      for (const player of players.filter((entry) => !entry.client._destroyed))
        expect(player.state).toEqual(host.state);
      const denial = makeTrackedClient();
      players.push(denial);
      expect(await denial.client.joinGame(rotatedCode, 'Denied viewer')).toEqual({ needsApproval: true });
      await settle();
      host.client.denyJoinRequest(true);
      await settle();
      await waitForRelayEvent(denial, 'joinDenied');
      expect(host.state.code).not.toBe(rotatedCode);
      expect(Object.keys(host.state.players)).toHaveLength(10);
      for (const player of players.filter((entry) => !entry.client._destroyed)) {
        expect({ ...player.state, rev: 0 }).toEqual({ ...host.state, rev: 0 });
      }
    } finally {
      players.forEach((player) => player.client.destroy());
    }
  }, 20_000);

  it('continues claims, calls, and votes with every host disconnected and restores the returning host', async () => {
    const host = makeTrackedClient();
    const code = await host.client.hostGame('Alice', ['horror'], [], false, { horror: 50 }, 25);
    const guest = makeTrackedClient();
    const other = makeTrackedClient();
    await guest.client.joinGame(code, 'Bob');
    await other.client.joinGame(code, 'Cara');
    host.client.startGame();
    await flush();
    host.client.destroy();
    setFakePlayerLastSeen(code, host.myId, Date.now() - 120_001);
    const text = guest.state.players[guest.myId].board[0];
    guest.client.toggleCall(text);
    guest.client.claim(0);
    await flush();
    expect(guest.state.players[host.myId].connected).toBe(false);
    expect(guest.state.pendingClaim.totalPlayers).toBe(2);
    other.client.vote(guest.state.pendingClaim.claimId, true);
    await flush();
    expect(guest.state.acceptedTropes).toContain(text);
    expect(other.state.acceptedTropes).toContain(text);
    expect(guest.state.callStats[guest.myId].correct).toBe(1);
    expect(guest.client.isHost()).toBe(false);
    expect(guest.state.hostIds).toEqual([host.myId]);
    const denied = await guest.client
      ._relayRequest('publish', {
        code,
        playerId: guest.myId,
        message: { t: 'action', action: { t: 'reset' } },
      })
      .catch((error) => error);
    expect(denied).toBeInstanceOf(Error);
    const returning = makeTrackedClient();
    returning.setAuthUserId(host.authUserId);
    sessionStorage.setItem('movie-bingo-session', JSON.stringify({ code, myId: host.myId, name: 'Alice' }));
    await returning.client.rejoinGame();
    expect(returning.state.acceptedTropes).toContain(text);
    expect(returning.client.isHost()).toBe(true);
    guest.client.destroy();
    other.client.destroy();
    returning.client.destroy();
  });

  it('enforces server claim deadlines even when a client asks to settle early', async () => {
    const host = makeTrackedClient();
    const code = await host.client.hostGame('Alice', ['horror'], [], false, { horror: 50 }, 25);
    const guest = makeTrackedClient();
    await guest.client.joinGame(code, 'Bob');
    host.client.startGame();
    await flush();
    const result = applyServerGameAction(host.state, guest.myId, { t: 'claim', index: 0 });
    const deadline = result.state.pendingClaim.expiresAt;
    delete result.state.pendingClaim.expiresAt;
    result.state.pendingClaim.serverManaged = false;
    const early = applyServerGameAction(result.state, guest.myId, { t: 'settleClaim' });
    expect(early.state.pendingClaim).not.toBeNull();
    expect(early.state.pendingClaim.serverManaged).toBe(true);
    expect(early.state.pendingClaim.expiresAt).toBe(deadline);
    host.client.destroy();
    guest.client.destroy();
    vi.spyOn(Date, 'now').mockReturnValue(deadline);
    const expired = applyServerGameAction(early.state, guest.myId, { t: 'settleClaim' });
    expect(expired.state.pendingClaim).toBeNull();
    expect(expired.state.claimHistory.at(-1).approved).toBe(false);
    expect(expired.messages).toContainEqual(expect.objectContaining({ t: 'resolved', approved: false }));
  });

  it('does not throttle committed server snapshots with the shared client-message bucket', async () => {
    const host = makeTrackedClient();
    await host.client.hostGame('Alice', ['horror'], [], false, { horror: 50 }, 25);
    const limiter = vi.spyOn(host.client, '_allowIncomingMessage').mockReturnValue(false);
    const snapshot = structuredClone(host.state);
    snapshot.serverRevision += 1;
    snapshot.movie = { title: 'Committed title', poster: null };
    host.client._onMessage({ t: 'state', sender: 'pserver', state: snapshot });
    expect(host.state.movie.title).toBe('Committed title');
    expect(limiter).not.toHaveBeenCalled();
    host.client.destroy();
  });

  it('forwards an optional recovery password during room creation and restores the host seat', async () => {
    const host = makeTrackedClient();
    const code = await host.client.hostGame(
      'Alice',
      ['horror'],
      [],
      false,
      { horror: 50 },
      25,
      [],
      { horror: 100 },
      { horror: { general: 100 } },
      null,
      'xy',
    );
    const hostId = host.myId;
    host.client.state.players[hostId].connected = false;
    await host.client._send({ t: 'state', state: host.client.state });

    const returning = makeTrackedClient();
    await expect(returning.client.joinGame(code, 'Alice on new device', 'xy')).resolves.toEqual({ needsChoice: false });

    expect(returning.myId).toBe(hostId);
    expect(returning.client.isHost()).toBe(true);
  });

  it('recovers the original host board and permissions with a recovery password', async () => {
    const host = makeTrackedClient();
    const code = await host.client.hostGame('Alice', ['horror'], [], false, { horror: 50 }, 25);
    const originalHostId = host.myId;
    const originalBoard = [...host.state.players[originalHostId].board];
    host.client.setHostRecoveryPassword('long secure recovery phrase');
    host.client.startGame();
    await flush();
    host.client.state.players[originalHostId].connected = false;
    await host.client._send({ t: 'state', state: host.client.state });
    await flush();

    const returning = makeTrackedClient();
    await expect(returning.client.joinGame(code, 'Alice on new device', 'incorrect recovery phrase')).rejects.toThrow(
      /incorrect/i,
    );
    await expect(
      returning.client.joinGame(code, 'Alice on new device', 'long secure recovery phrase'),
    ).resolves.toEqual({ needsChoice: false });
    await flush();

    expect(returning.myId).toBe(originalHostId);
    expect(returning.client.isHost()).toBe(true);
    expect(returning.state.players[originalHostId]).toMatchObject({
      name: 'Alice on new device',
      connected: true,
      board: originalBoard,
    });
    await host.client._send({ t: 'state', state: host.client.state });
    expect(host.events.some((event) => event.type === 'relayError')).toBe(true);
  });

  it('recovers the original host seat and board with the server-verified recovery password', async () => {
    const host = makeTrackedClient();
    const code = await host.client.hostGame('Alice', ['horror'], [], false, { horror: 50 }, 25);
    const hostId = host.myId;
    const originalBoard = [...host.state.players[hostId].board];
    host.client.setHostRecoveryPassword('long secure recovery phrase');
    host.client.startGame();
    await flush();

    host.client.state.players[hostId].connected = false;
    await host.client._send({ t: 'state', state: host.client.state });
    await flush();

    const returning = makeTrackedClient();
    await expect(returning.client.joinGame(code, 'Alice new device', 'incorrect recovery phrase')).rejects.toThrow(
      /incorrect/i,
    );
    const result = await returning.client.joinGame(code, 'Alice new device', 'long secure recovery phrase');
    await flush();

    expect(result).toEqual({ needsChoice: false });
    expect(returning.client.isHost()).toBe(true);
    expect(returning.myId).toBe(hostId);
    expect(returning.state.players[hostId]).toMatchObject({
      name: 'Alice new device',
      connected: true,
      board: originalBoard,
    });
    await host.client._send({ t: 'state', state: host.client.state });
    expect(host.events.some((event) => event.type === 'relayError')).toBe(true);
  });

  it('ignores malformed relay payloads and prototype-like action player ids', async () => {
    const host = makeTrackedClient();
    await host.client.hostGame('Alice', ['horror'], [], false, { horror: 50 }, 25);
    const originalState = host.client.state;

    expect(() => host.client._onMessage(null)).not.toThrow();
    expect(() => host.client._onMessage([])).not.toThrow();
    expect(() =>
      host.client._onMessage({ t: 'state', sender: 'pattacker', state: { rev: 100, players: {}, seatOrder: [] } }),
    ).not.toThrow();
    expect(() =>
      host.client._onMessage({ t: 'migrate', sender: 'pattacker', newCode: 'WXYZ', state: null }),
    ).not.toThrow();
    host.client._pendingJoin = { resolve: vi.fn() };
    expect(() =>
      host.client._onMessage({
        t: 'welcome',
        sender: 'pattacker',
        to: host.myId,
        state: { players: {}, seatOrder: [] },
      }),
    ).not.toThrow();
    host.client._pendingJoin = null;
    expect(() =>
      host.client._onMessage({
        t: 'action',
        sender: 'pattacker',
        from: 'toString',
        action: { t: 'claim', index: 0 },
      }),
    ).not.toThrow();
    expect(() =>
      host.client._onMessage({ t: 'join', sender: 'pattacker', from: '__proto__', name: 'Intruder' }),
    ).not.toThrow();
    expect(() =>
      host.client._onMessage({ t: 'join', sender: 'pattacker', from: 'toString', name: 'Intruder' }),
    ).not.toThrow();
    expect(() =>
      host.client._onMessage({ t: 'rejoin', sender: 'pattacker', from: 'toString', name: 'Intruder' }),
    ).not.toThrow();
    expect(() =>
      host.client._onMessage({ t: 'resolved', approvedBy: {}, missedCalls: {}, wagerFreedIds: {} }),
    ).not.toThrow();
    expect(() => host.client._onPeerLeft('toString')).not.toThrow();
    expect(() => host.client._notePeerAlive('toString')).not.toThrow();
    expect(() => host.client._markDisconnected('toString')).not.toThrow();

    expect(host.client.state).toBe(originalState);
    expect(host.client.state.pendingClaim).toBeNull();
    expect(Object.keys(host.client.state.players)).toEqual([host.myId]);
    expect(Object.prototype.toString.connected).toBeUndefined();
  });

  it('sanitizes malformed join and profile names without changing the existing profile', async () => {
    const host = makeTrackedClient();
    await host.client.hostGame('Alice', ['horror'], [], false, { horror: 50 }, 25);

    expect(() => host.client._handleJoin('pattacker', { trim: 'not a function' })).not.toThrow();
    expect(host.state.players.pattacker.name).toBe('Player');
    expect(() => host.client._handleRejoin(host.myId, { trim: 'not a function' })).not.toThrow();
    expect(() =>
      host.client._applyAction(host.myId, { t: 'changeName', name: { trim: 'not a function' } }),
    ).not.toThrow();
    expect(host.state.players[host.myId].name).toBe('Alice');
  });

  it('limits inbound message bursts per sender, then allows messages after the window', async () => {
    vi.spyOn(Date, 'now').mockReturnValue(1_000);
    const host = makeTrackedClient();
    await host.client.hostGame('Alice', ['horror'], [], false, { horror: 50 }, 25);

    for (let index = 0; index < 61; index++) {
      host.client._onMessage({ t: 'reaction', sender: 'pattacker', from: 'pattacker', emoji: '🔥' });
    }
    expect(host.events.filter((event) => event.type === 'reaction')).toHaveLength(60);

    host.client._onMessage({ t: 'reaction', sender: 'pattacker', from: 'pattacker', emoji: '💥' });
    expect(host.events.filter((event) => event.type === 'reaction')).toHaveLength(60);
    Date.now.mockReturnValue(11_000);
    host.client._onMessage({ t: 'reaction', sender: 'pattacker', from: 'pattacker', emoji: '🔥' });
    expect(host.events.filter((event) => event.type === 'reaction')).toHaveLength(61);
  });

  it('filters malformed claim offers, reactions, and rejection notices', async () => {
    const host = makeTrackedClient();
    await host.client.hostGame('Alice', ['horror'], [], false, { horror: 50 }, 25);
    const choice = vi.fn();
    host.client._pendingJoin = { choice };
    host.client._onMessage({
      t: 'claimOffer',
      sender: 'pattacker',
      to: host.myId,
      options: [
        { id: '__proto__', name: 'Invalid', avatar: '🍿', seat: 0 },
        { id: 'pformer', name: 'Former player', avatar: '🍿', seat: 1 },
      ],
      allowNew: true,
    });
    expect(choice).toHaveBeenCalledWith([{ id: 'pformer', name: 'Former player', avatar: '🍿', seat: 1 }], true);
    host.client._pendingJoin = null;

    host.client._onMessage({ t: 'reaction', sender: 'pattacker', from: 'pattacker', emoji: '💥' });
    host.client._onMessage({ t: 'reaction', sender: 'pattacker', from: 'pattacker', emoji: '🔥' });
    host.client._onMessage({ t: 'proposalRejected', sender: 'pattacker', to: host.myId, message: 'x'.repeat(500) });

    expect(host.events.filter((event) => event.type === 'reaction')).toEqual([
      { type: 'reaction', from: 'pattacker', emoji: '🔥' },
    ]);
    expect(host.events.find((event) => event.type === 'proposalRejected').message).toHaveLength(240);
  });

  it('holds trope views back and sends them with the next action, after a delay, or when hidden', async () => {
    const host = makeTrackedClient();
    await host.client.hostGame('Alice', ['horror'], [], false, { horror: 50 }, 25);
    const [first, second, third] = host.state.players[host.myId].board;
    const views = () => host.state.superlativeStats?.[host.myId]?.views || 0;
    vi.useFakeTimers();
    try {
      host.client.recordTropeView(first);
      await vi.advanceTimersByTimeAsync(10000);
      host.client.recordTropeView(second);
      expect(views()).toBe(0);
      await vi.advanceTimersByTimeAsync(5000);
      expect(views()).toBe(2);

      host.client.recordTropeView(third);
      host.client.setWager([0]);
      await vi.advanceTimersByTimeAsync(0);
      expect(views()).toBe(3);

      host.client.recordTropeView(first);
      const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
      document.dispatchEvent(new Event('visibilitychange'));
      await vi.advanceTimersByTimeAsync(0);
      expect(views()).toBe(4);
      visibility.mockRestore();
    } finally {
      vi.useRealTimers();
    }
  });

  it('replicates superlative activity and outcomes so every player derives the same awards', async () => {
    const host = makeTrackedClient();
    const code = await host.client.hostGame('Alice', ['horror'], [], false, { horror: 50 }, 25);
    const guest = makeTrackedClient();
    await guest.client.joinGame(code, 'Bob');
    await flush();
    const [first, second] = host.state.players[host.myId].board;
    host.client.recordTropeView(first);
    host.client.recordTropeView(second);
    host.client.recordTropeView(first);
    guest.client.recordTropeView(first);
    guest.client.recordTropeView('Not in the pool');
    await Promise.all([host.client.flushTropeViews(), guest.client.flushTropeViews()]);
    await flush();
    expect(host.state.superlativeStats[host.myId]).toMatchObject({ views: 3, viewedTropes: [first, second] });
    expect(host.state.superlativeStats[guest.myId]).toMatchObject({ views: 1, viewedTropes: [first] });
    expect(guest.state.superlativeStats).toEqual(host.state.superlativeStats);

    host.client.startGame();
    await flush();
    host.client.claim(0);
    await flush();
    expect(guest.state.superlativeMilestones[host.myId]).toMatchObject({ firstProposal: true });
    expect(host.state.acceptedTropes).toEqual([]);
    guest.client.vote(host.state.pendingClaim.claimId, true);
    await flush();
    expect(host.state.superlativeMilestones[host.myId]).toMatchObject({
      firstAccepted: true,
      firstAcceptedTied: false,
    });
    expect(host.state.superlativeStats[guest.myId].approvalVotes).toBe(1);
    expect(host.state.superlativeStats[guest.myId].otherApprovalVotes).toBe(1);
    expect(host.state.superlativeStats[host.myId].otherApprovalVotes).toBe(0);
    expect(host.state.superlativeStats[host.myId].acceptedProposals).toBe(1);
    expect(guest.state.acceptedTropeProposers[first]).toEqual([host.myId]);

    guest.client.proposeAccept(second);
    await flush();
    host.client.vote(host.state.pendingClaim.claimId, false);
    await flush();
    expect(host.state.superlativeStats[guest.myId].rejections).toBe(1);
    guest.client.proposeAccept(second);
    await flush();
    host.client.vote(host.state.pendingClaim.claimId, true);
    await flush();
    expect(host.state.superlativeStats[guest.myId]).toMatchObject({
      submissions: 2,
      acceptedAfterRejection: 1,
      marksAfterRejection: 1,
      acceptedProposals: 1,
    });
    expect(guest.state.superlativeStats).toEqual(host.state.superlativeStats);
    expect(guest.state.superlativeMilestones).toEqual(host.state.superlativeMilestones);
    const names = (state) =>
      Object.fromEntries(
        Object.entries(getPlayerSuperlatives(Object.values(state.players), state)).map(([id, awards]) => [
          id,
          awards.map((award) => award.name),
        ]),
      );
    expect(names(host.state)).toEqual(names(guest.state));
    const snapshot = GameClient.getSavedSnapshot(code);
    expect(snapshot.state.superlativeStats).toEqual(host.state.superlativeStats);
    expect(snapshot.state.superlativeMilestones).toEqual(host.state.superlativeMilestones);
    expect(snapshot.state.acceptedTropeProposers).toEqual(host.state.acceptedTropeProposers);
    host.client.resetGame(['horror'], [], false, { horror: 50 }, 25);
    await flush();
    expect(host.state.superlativeStats).toEqual({});
    expect(guest.state.superlativeMilestones).toEqual({});
    expect(guest.state.acceptedTropeProposers).toEqual({});
  });

  it('does not award exclusive first-bingo or first-wager milestones to simultaneous winners', async () => {
    const host = makeTrackedClient();
    const code = await host.client.hostGame('Alice', ['horror'], [], false, { horror: 50 }, 25);
    const guest = makeTrackedClient();
    await guest.client.joinGame(code, 'Bob');
    await flush();
    host.client.state.players[guest.myId].board = [...host.state.players[host.myId].board];
    await host.client._send({ t: 'state', state: host.client.state });
    host.client.setWager([0]);
    host.client.startGame();
    await flush();
    host.client.state.players[guest.myId].wagered = [0];
    await host.client._send({ t: 'state', state: host.client.state });
    await flush();
    for (const index of [0, 1, 2, 3, 4]) {
      host.client.claim(index);
      await flush();
      guest.client.vote(host.state.pendingClaim.claimId, true);
      await flush();
    }
    for (const player of Object.values(host.state.players)) {
      const metrics = getSuperlativeMetrics(player, host.state);
      expect(metrics.bingos).toBe(1);
      expect(metrics.firstBingo).toBe(false);
      expect(metrics.firstWagerHit).toBe(false);
    }
    const awards = getPlayerAwards(Object.values(host.state.players), host.state);
    for (const playerAwards of Object.values(awards)) {
      expect(playerAwards.superlatives.map((award) => award.name)).not.toEqual(
        expect.arrayContaining(['First Bingo', 'First Wager Achieved']),
      );
      expect(playerAwards.badges.map((award) => award.name)).not.toContain('Pattern Hunter');
    }
    expect(guest.state.superlativeMilestones).toEqual(host.state.superlativeMilestones);
  });

  it('records both simultaneous bingo lines again after the completing trope is undone and reaccepted', async () => {
    const host = makeTrackedClient();
    const code = await host.client.hostGame('Alice', ['horror'], [], false, { horror: 50 }, 25);
    const guest = makeTrackedClient();
    await guest.client.joinGame(code, 'Bob');
    host.client.startGame();
    await flush();
    const marked = [1, 2, 3, 4, 5, 10, 15, 20];
    host.client.state.players[host.myId].marked = marked;
    host.client.state.acceptedTropes = marked.map((index) => host.state.players[host.myId].board[index]);
    await host.client._send({ t: 'state', state: host.client.state });
    await flush();

    host.client.claim(0);
    await flush();
    guest.client.vote(host.state.pendingClaim.claimId, true);
    await flush();
    const original = host.state.bingoEvents.filter((event) => event.playerId === host.myId);
    expect(original.map((event) => event.count)).toEqual([1, 2]);
    host.client.claim(0);
    await flush();
    guest.client.vote(host.state.pendingClaim.claimId, true);
    await flush();
    expect(getSuperlativeMetrics(host.state.players[host.myId], host.state).bingos).toBe(0);
    host.client.claim(0);
    await flush();
    guest.client.vote(host.state.pendingClaim.claimId, true);
    await flush();
    const events = host.state.bingoEvents.filter((event) => event.playerId === host.myId);
    expect(events).toHaveLength(4);
    expect(events.slice(-2).map((event) => event.count)).toEqual([1, 2]);
    expect(new Set(events.map((event) => event.id)).size).toBe(4);
    expect(guest.state.bingoEvents).toEqual(host.state.bingoEvents);
  });

  it('records a different newly completed line even when its bingo total matches a historical total', async () => {
    const host = makeTrackedClient();
    await host.client.hostGame('Alice', ['horror'], [], false, { horror: 50 }, 25);
    host.client.startGame();
    await flush();
    const player = host.client.state.players[host.myId];
    player.marked = [0, 1, 2, 3, 4, 5, 6, 7, 8];
    host.client.state.acceptedTropes = player.marked.map((index) => player.board[index]);
    host.client.state.bingoEvents = [{ id: 'old-first-row', playerId: host.myId, count: 1, ts: 0 }];
    await host.client._send({ t: 'state', state: host.client.state });
    host.client.claim(0);
    await flush();
    expect(getSuperlativeMetrics(host.state.players[host.myId], host.state).bingos).toBe(0);
    host.client.claim(9);
    await flush();
    expect(getSuperlativeMetrics(host.state.players[host.myId], host.state).bingos).toBe(1);
    expect(host.state.bingoEvents).toHaveLength(2);
    expect(host.state.bingoEvents.at(-1)).toMatchObject({ playerId: host.myId, count: 1 });
    expect(host.state.bingoEvents.at(-1).id).not.toBe('old-first-row');
  });

  it('shares explicitly selected optional trope presets in the game pool and snapshots', async () => {
    const host = makeTrackedClient();
    const chosen = ['A continuity error', 'Unconvincing visual effects'];
    const code = await host.client.hostGame('Alice', ['horror'], [], false, { horror: 50 }, 25, chosen);
    const guest = makeTrackedClient();
    await guest.client.joinGame(code, 'Bob');
    await flush();
    expect(guest.state.tropePool).toEqual(expect.arrayContaining(chosen));
    expect(GameClient.getSavedSnapshot(code).state.tropePool).toEqual(expect.arrayContaining(chosen));
    expect(guest.state.tropePool).not.toContain('A woman is called a bitch');
  });

  it('queues different observations, merges duplicates and keeps free-form scene context', async () => {
    const host = makeTrackedClient();
    const code = await host.client.hostGame('Alice', ['horror'], [], false, { horror: 50 }, 25);
    const guest = makeTrackedClient();
    await guest.client.joinGame(code, 'Bob');
    host.client.startGame();
    await flush();
    const [first, second, third] = host.state.players[host.myId].board;
    host.client.claim(0, { note: '  Kitchen scene  ', timestamp: '12:34' });
    await flush();
    guest.client.proposeAccept(second, { note: 'B'.repeat(300), timestamp: 'wrong' });
    await flush();
    host.client.claim(1, { note: 'Same observation', timestamp: '00:12:35' });
    guest.client.proposeAccept(third);
    await flush();
    expect(host.state.pendingClaim.text).toBe(first);
    expect(host.state.pendingClaim.sceneContexts[0]).toMatchObject({ note: 'Kitchen scene', timestamp: '12:34' });
    expect(guest.state.claimQueue).toHaveLength(2);
    expect(host.state.claimQueue[0].proposedBy).toEqual([guest.myId, host.myId]);
    expect(host.state.claimQueue[0].sceneContexts[0].note).toHaveLength(240);
    expect(host.state.claimQueue[0].sceneContexts[0].timestamp).toBe('wrong');
    guest.client.withdrawQueuedClaim(host.state.claimQueue[1].id);
    await flush();
    expect(host.state.claimQueue).toHaveLength(1);
    guest.client.vote(host.state.pendingClaim.claimId, true);
    await flush();
    expect(host.state.acceptedTropes).toEqual(expect.arrayContaining([first, second]));
    expect(host.state.claimQueue).toEqual([]);
    expect(host.state.claimHistory).toHaveLength(2);
    expect(guest.state.claimHistory).toEqual(host.state.claimHistory);
    expect(GameClient.getSavedSnapshot(code).state.claimHistory[0].sceneContexts[0].note).toBe('Kitchen scene');
  });

  it('advances queued proposals on cancellation and rejects overflowing submissions visibly', async () => {
    const host = makeTrackedClient();
    const code = await host.client.hostGame('Alice', ['horror'], [], false, { horror: 50 }, 25);
    const guest = makeTrackedClient();
    await guest.client.joinGame(code, 'Bob');
    host.client.startGame();
    await flush();
    host.client.claim(0);
    await flush();
    for (const index of [1, 2, 3, 4, 5, 6]) guest.client.proposeAccept(host.state.players[host.myId].board[index]);
    await flush();
    expect(host.state.claimQueue).toHaveLength(5);
    expect(guest.events.some((event) => event.type === 'proposalRejected')).toBe(true);
    const next = host.state.claimQueue[0].text;
    host.client.cancelClaim(host.state.pendingClaim.claimId);
    await flush();
    expect(guest.state.pendingClaim.text).toBe(next);
    expect(guest.state.claimQueue).toHaveLength(4);
    host.client.resetGame(['horror'], [], false, { horror: 50 }, 25);
    await flush();
    expect(guest.state.claimQueue).toEqual([]);
    expect(guest.state.claimHistory).toEqual([]);
  });

  it('retains a disconnected players queued observation and does not let others withdraw it', async () => {
    const host = makeTrackedClient();
    const code = await host.client.hostGame('Alice', ['horror'], [], false, { horror: 50 }, 25);
    const guest = makeTrackedClient();
    await guest.client.joinGame(code, 'Bob');
    host.client.startGame();
    await flush();
    host.client.claim(0);
    await flush();
    guest.client.proposeAccept(host.state.players[host.myId].board[1]);
    await flush();
    const queueId = host.state.claimQueue[0].id;
    host.client.withdrawQueuedClaim(queueId);
    await flush();
    expect(host.state.claimQueue).toHaveLength(1);
    guest.client.destroy();
    setFakePlayerLastSeen(code, guest.myId, Date.now() - 120_001);
    host.client.state.players[guest.myId].connected = false;
    host.client.cancelClaim(host.state.pendingClaim.claimId);
    await flush();
    expect(host.state.pendingClaim).toBeNull();
    expect(host.state.claimQueue[0].id).toBe(queueId);
    host.client.state.players[guest.myId].connected = true;
    host.client._drainClaimQueue();
    await flush();
    expect(host.state.pendingClaim.byId).toBe(guest.myId);
  });

  it('keeps the reconnect avatar in sync with profile changes', async () => {
    const host = makeTrackedClient();
    await host.client.hostGame('Alice', ['horror'], [], false, { horror: 50 }, 25);
    expect(GameClient.getSavedSession().avatar).toBe(host.state.players[host.myId].avatar);
    host.client.changeAvatar('🍿');
    await flush();
    expect(GameClient.getSavedSession()).toMatchObject({ name: 'Alice', avatar: '🍿' });
  });

  it('lets a second player join pre-game and syncs both clients to 2 players', async () => {
    const host = makeTrackedClient();
    const code = await host.client.hostGame('Alice', ['horror'], [], false, { horror: 50 }, 25);

    const guest = makeTrackedClient();
    const result = await guest.client.joinGame(code, 'Bob');

    expect(result).toEqual({ needsChoice: false });
    await flush();

    expect(Object.values(host.state.players)).toHaveLength(2);
    expect(Object.values(guest.state.players)).toHaveLength(2);
    expect(guest.state.players[guest.myId].name).toBe('Bob');
    expect(guest.state.players[guest.myId].seat).toBe(1);
  });

  it('rejects joining with a blank name', async () => {
    const host = makeTrackedClient();
    await host.client.hostGame('Alice', ['horror'], [], false, { horror: 50 }, 25);
    const guest = makeTrackedClient();
    await expect(guest.client.joinGame('ABCD', '   ')).rejects.toThrow(/enter your name/i);
  });

  it('rejects a join attempt if the relay subscription never completes', async () => {
    vi.useFakeTimers();
    const guest = makeTrackedClient();
    const removeChannel = vi.fn();
    const originalSupabase = guest.client.supabase;
    guest.client.supabase = {
      ...originalSupabase,
      channel: () => ({
        on() {
          return this;
        },
        subscribe() {
          return this;
        },
      }),
      removeChannel,
      functions: {
        async invoke(_name, { body }) {
          if (body.operation === 'join')
            return { data: { playerId: body.requestedPlayerId, status: 'active' }, error: null };
          return originalSupabase.functions.invoke(_name, { body });
        },
      },
    };

    const assertion = expect(guest.client.joinGame('ABCD', 'Bob')).rejects.toThrow(/could not connect to the relay/i);
    await vi.advanceTimersByTimeAsync(10000);
    await assertion;
    expect(removeChannel).toHaveBeenCalledTimes(1);
  });

  it('rejects hosting if the relay subscription never completes', async () => {
    vi.useFakeTimers();
    const host = makeTrackedClient();
    const originalSupabase = host.client.supabase;
    host.client.supabase = {
      ...originalSupabase,
      channel: () => ({
        on() {
          return this;
        },
        subscribe() {
          return this;
        },
      }),
      removeChannel: vi.fn(),
      functions: {
        async invoke(_name, { body }) {
          if (body.operation === 'create') return { data: { playerId: body.playerId }, error: null };
          return originalSupabase.functions.invoke(_name, { body });
        },
      },
    };

    const assertion = expect(host.client.hostGame('Alice', ['horror'], [], false, { horror: 50 }, 25)).rejects.toThrow(
      /could not connect to the relay/i,
    );
    await vi.advanceTimersByTimeAsync(10000);
    await assertion;
  });

  it('lets a player set and clear wagers before the game starts', async () => {
    const host = makeTrackedClient();
    await host.client.hostGame('Alice', ['horror'], [], false, { horror: 50 }, 25);

    host.client.setWager([0, 1, 2]);
    await flush();
    expect(host.state.players[host.myId].wagered).toEqual([0, 1, 2]);

    host.client.setWager([]);
    await flush();
    expect(host.state.players[host.myId].wagered).toEqual([]);
  });

  it('shares and snapshots successful callers, clearing their markers on undo and reset', async () => {
    const host = makeTrackedClient();
    const code = await host.client.hostGame('Alice', ['horror'], [], false, { horror: 50 }, 25);
    const guest = makeTrackedClient();
    await guest.client.joinGame(code, 'Bob');
    host.client.startGame();
    await flush();
    const text = host.state.players[host.myId].board[0];
    host.client.toggleCall(text);
    guest.client.toggleCall(text);
    await flush();
    host.client.claim(0);
    await flush();
    guest.client.vote(host.state.pendingClaim.claimId, true);
    await flush();
    const expected = [host.myId, guest.myId].map((id) => {
      const player = host.state.players[id];
      return { id, name: player.name, avatar: player.avatar };
    });
    expect(host.state.acceptedCalls[text]).toEqual(expected);
    expect(guest.state.acceptedCalls[text]).toEqual(expected);
    expect(GameClient.getSavedSnapshot(code).state.acceptedCalls[text]).toEqual(expected);
    expect(host.state.calls[host.myId]).toBeUndefined();
    host.client.claim(0);
    await flush();
    guest.client.vote(host.state.pendingClaim.claimId, true);
    await flush();
    expect(guest.state.acceptedCalls[text]).toBeUndefined();
    host.client.claim(0);
    await flush();
    guest.client.vote(host.state.pendingClaim.claimId, true);
    await flush();
    expect(guest.state.acceptedCalls[text]).toBeUndefined();
    host.client.resetGame(['horror'], [], false, { horror: 50 }, 25);
    await flush();
    expect(host.state.acceptedCalls).toEqual({});
    expect(guest.state.acceptedCalls).toEqual({});
  });

  it('removes a successful-call association when the accepted trope is replaced', async () => {
    const host = makeTrackedClient();
    await host.client.hostGame('Alice', ['horror'], [], false, { horror: 50 }, 25);
    host.client.startGame();
    const text = host.state.players[host.myId].board[0];
    host.client.toggleCall(text);
    host.client.claim(0);
    await flush();
    expect(host.state.acceptedCalls[text]).toHaveLength(1);
    host.client.claimLifecycle.applyReplacement({ oldText: text, affectedIds: [host.myId] }, 'A fresh replacement');
    expect(host.state.acceptedCalls[text]).toBeUndefined();
  });

  it('tracks a call, lets the player withdraw it, and records a correct call on approval', async () => {
    const host = makeTrackedClient();
    await host.client.hostGame('Alice', ['horror'], [], false, { horror: 50 }, 25);
    host.client.startGame();
    await flush();
    const text = host.state.players[host.myId].board[0];

    host.client.toggleCall(text);
    await flush();
    expect(host.state.calls[host.myId]).toBe(text);
    expect(host.state.callStats[host.myId].made).toBe(1);

    host.client.toggleCall(text);
    await flush();
    expect(host.state.calls[host.myId]).toBeUndefined();
    expect(host.state.callHistory[host.myId]).toEqual([expect.objectContaining({ text, status: 'withdrawn' })]);

    host.client.toggleCall(text);
    host.client.claim(0);
    await flush();
    expect(host.state.calls[host.myId]).toBeUndefined();
    expect(host.state.callStats[host.myId]).toMatchObject({ made: 2, correct: 1 });
    expect(host.state.callHistory[host.myId].map((entry) => entry.status)).toEqual(['withdrawn', 'scored']);
  });

  it('replicates and snapshots changed, scored, and replaced calls, then clears history on reset', async () => {
    const host = makeTrackedClient();
    const code = await host.client.hostGame('Alice', ['horror'], [], false, { horror: 50 }, 25);
    const guest = makeTrackedClient();
    await guest.client.joinGame(code, 'Bob');
    host.client.startGame();
    await flush();
    const [first, second, third] = host.state.players[host.myId].board;
    host.client.toggleCall(first);
    host.client.toggleCall(second);
    await flush();
    expect(guest.state.callHistory[host.myId].map((call) => call.status)).toEqual(['changed', 'active']);
    host.client.claim(1);
    await flush();
    guest.client.vote(host.state.pendingClaim.claimId, true);
    await flush();
    expect(guest.state.callHistory[host.myId][1]).toMatchObject({ text: second, status: 'scored' });
    host.client.claim(1);
    await flush();
    guest.client.vote(host.state.pendingClaim.claimId, true);
    await flush();
    expect(host.state.callHistory[host.myId][1].status).toBe('scored');
    host.client.toggleCall(third);
    await flush();
    host.client.claimLifecycle.applyReplacement({ oldText: third, affectedIds: [host.myId] }, 'Replacement trope');
    await host.client._send({ t: 'state', state: host.client.state });
    await flush();
    expect(guest.state.callHistory[host.myId][2]).toMatchObject({ text: third, status: 'replaced' });
    expect(GameClient.getSavedSnapshot(code).state.callHistory).toEqual(host.state.callHistory);
    host.client.resetGame(['horror'], [], false, { horror: 50 }, 25);
    await flush();
    expect(host.state.callHistory).toEqual({});
    expect(guest.state.callHistory).toEqual({});
  });

  it('notifies every missed caller on acceptance while preserving calls until they choose to drop them', async () => {
    const host = makeTrackedClient();
    const code = await host.client.hostGame('Alice', ['horror'], [], false, { horror: 50 }, 25);
    const guest = makeTrackedClient();
    const winner = makeTrackedClient();
    await guest.client.joinGame(code, 'Bob');
    await winner.client.joinGame(code, 'Carol');
    host.client.startGame();
    await flush();
    const [hostCall, guestCall, accepted] = host.state.players[host.myId].board;
    host.client.toggleCall(hostCall);
    guest.client.toggleCall(guestCall);
    winner.client.toggleCall(accepted);
    await flush();

    winner.client.claim(winner.state.players[winner.myId].board.indexOf(accepted));
    await flush();
    host.client.vote(host.state.pendingClaim.claimId, true);
    await flush();

    for (const participant of [host, guest, winner]) {
      const event = participant.events.findLast((entry) => entry.type === 'claimResolved');
      expect(event.missedCalls).toEqual(
        expect.arrayContaining([
          { playerId: host.myId, text: hostCall },
          { playerId: guest.myId, text: guestCall },
        ]),
      );
      expect(event.missedCalls).toHaveLength(2);
      expect(participant.state.calls[host.myId]).toBe(hostCall);
      expect(participant.state.calls[guest.myId]).toBe(guestCall);
      expect(participant.state.calls[winner.myId]).toBeUndefined();
      expect(participant.state.callStats[winner.myId].correct).toBe(1);
    }

    host.client.toggleCall(hostCall);
    await flush();
    expect(guest.state.calls[host.myId]).toBeUndefined();
    expect(guest.state.calls[guest.myId]).toBe(guestCall);
  });

  it('does not flag missed calls for rejected claims or approved unmarks', async () => {
    const host = makeTrackedClient();
    const code = await host.client.hostGame('Alice', ['horror'], [], false, { horror: 50 }, 25);
    const guest = makeTrackedClient();
    await guest.client.joinGame(code, 'Bob');
    host.client.startGame();
    await flush();
    host.client.toggleCall(host.state.players[host.myId].board[0]);
    host.client.claim(1);
    await flush();
    guest.client.vote(guest.state.pendingClaim.claimId, false);
    await flush();
    expect(guest.events.findLast((entry) => entry.type === 'claimResolved').missedCalls).toEqual([]);

    host.client.claim(1);
    await flush();
    guest.client.vote(guest.state.pendingClaim.claimId, true);
    await flush();
    host.client.claim(1);
    await flush();
    guest.client.vote(guest.state.pendingClaim.claimId, true);
    await flush();
    expect(guest.events.findLast((entry) => entry.type === 'claimResolved')).toMatchObject({
      kind: 'unmark',
      approved: true,
      missedCalls: [],
    });
  });

  it('caps wagers at 5 and ignores the free-space index', async () => {
    const host = makeTrackedClient();
    await host.client.hostGame('Alice', ['horror'], [], true, { horror: 50 }, 25);

    host.client.setWager([0, 1, 2, 3, 4, 5, 12]);
    await flush();
    const wagered = host.state.players[host.myId].wagered;
    expect(wagered).toHaveLength(5);
    expect(wagered).not.toContain(12);
  });

  it('starts the game and propagates started=true to every client', async () => {
    const host = makeTrackedClient();
    const code = await host.client.hostGame('Alice', ['horror'], [], false, { horror: 50 }, 25);
    const guest = makeTrackedClient();
    await guest.client.joinGame(code, 'Bob');
    await flush();

    host.client.startGame();
    await flush();

    expect(host.events.filter((event) => event.type === 'relayError')).toEqual([]);
    expect(host.state.started).toBe(true);
    expect(guest.state.started).toBe(true);
  });

  it('shares cached IMDb details from setup, snapshots them, and preserves them on host updates', async () => {
    const host = makeTrackedClient();
    const movie = {
      title: 'Example Show',
      year: '2024',
      type: 'series',
      poster: 'https://example.com/poster.jpg',
      imdbID: 'tt1234',
      director: 'A Director',
      actors: 'An Actor',
      genres: ['drama'],
      unmapped: [],
      subgenreSelections: [{ genre: 'drama', subgenre: 'family-drama' }],
    };
    const code = await host.client.hostGame('Alice', ['horror'], [], false, { horror: 50 }, 25, [], {}, {}, movie);
    const guest = makeTrackedClient();
    await guest.client.joinGame(code, 'Bob');
    await flush();
    expect(guest.state.movie).toEqual(movie);
    expect(GameClient.getSavedSnapshot(code).state.movie).toEqual(movie);
    guest.client.updateMovie({ title: 'Unauthorized title', poster: null });
    await flush();
    expect(host.state.movie.title).toBe('Example Show');
    host.client.updateMovie({ ...movie, title: 'Updated Show' });
    await flush();
    expect(guest.state.movie).toMatchObject({ ...movie, title: 'Updated Show' });
    host.client.updateMovie({ title: 'Manual title', poster: null });
    await flush();
    expect(guest.state.movie).toMatchObject({
      title: 'Manual title',
      poster: null,
      imdbID: null,
      director: null,
      actors: null,
      genres: [],
    });
  });

  it('creates a relay-valid game from holiday movie metadata and suggestions', async () => {
    const host = makeTrackedClient();
    const invoke = vi.spyOn(host.client.supabase.functions, 'invoke');
    const holidaySelections = [
      { genre: 'horror', subgenre: 'slasher' },
      { genre: 'holiday', subgenre: 'christmas' },
    ];
    const movie = {
      title: 'Terrifier 3',
      year: '2024',
      type: 'movie',
      poster: null,
      imdbID: 'tt27911000',
      director: 'Damien Leone',
      actors: 'Lauren LaVera, David Howard Thornton',
      genres: ['horror', 'thriller', 'holiday'],
      unmapped: [],
      subgenreSelections: holidaySelections,
    };

    try {
      await host.client.hostGame(
        'Alice',
        ['horror', 'thriller', 'holiday'],
        holidaySelections,
        false,
        {},
        25,
        [],
        {},
        {},
        movie,
      );

      const request = invoke.mock.calls.find(([, options]) => options.body.operation === 'create')?.[1].body;
      expect(request).toBeDefined();
      expect(() => validateRelayPayload(request)).not.toThrow();
    } finally {
      host.client.destroy();
    }
  });

  it('updates movie theme metadata without changing the active board configuration', async () => {
    const host = makeTrackedClient();
    await host.client.hostGame('Alice', ['horror'], [], false, { horror: 50 }, 25);
    const originalBoard = [...host.state.players[host.myId].board];

    host.client.updateMovie({
      title: 'Example Show',
      type: 'series',
      genres: ['drama', 'tv'],
      subgenreSelections: [{ genre: 'drama', subgenre: 'family-drama' }],
    });
    await flush();

    expect(host.state.movie).toMatchObject({
      title: 'Example Show',
      themeGenres: ['drama', 'tv'],
      themeSubgenreSelections: [{ genre: 'drama', subgenre: 'family-drama' }],
    });
    expect(host.state.genres).toEqual(['horror']);
    expect(host.state.players[host.myId].board).toEqual(originalBoard);
  });

  it('resolves a claim as approved once a majority votes yes, and marks it on every matching board', async () => {
    const host = makeTrackedClient();
    // totalTropes === board size means every player's board is the exact
    // same set of 25 texts (just shuffled), guaranteeing the claimed trope
    // exists on both boards -- makes the assertions deterministic.
    const code = await host.client.hostGame('Alice', ['horror'], [], false, { horror: 50 }, 25);
    const guest = makeTrackedClient();
    await guest.client.joinGame(code, 'Bob');
    await flush();
    host.client.startGame();
    await flush();

    const claimedText = host.state.players[host.myId].board[0];
    host.client.claim(0);
    await flush();

    expect(host.state.pendingClaim).not.toBeNull();
    expect(host.state.pendingClaim.kind).toBe('mark');

    const claimId = host.state.pendingClaim.claimId;
    guest.client.vote(claimId, true);
    await flush();

    expect(host.state.pendingClaim).toBeNull();
    expect(host.state.acceptedTropes).toContain(claimedText);
    const hostIdx = host.state.players[host.myId].board.indexOf(claimedText);
    const guestIdx = guest.state.players[guest.myId].board.indexOf(claimedText);
    expect(host.state.players[host.myId].marked).toContain(hostIdx);
    expect(guest.state.players[guest.myId].marked).toContain(guestIdx);
    const hostResolved = host.events.find((e) => e.type === 'claimResolved' && e.approved);
    const guestResolved = guest.events.find((e) => e.type === 'claimResolved' && e.approved);
    expect(hostResolved.approvedBy.map((player) => player.name)).toEqual(['Alice', 'Bob']);
    expect(guestResolved.approvedBy.map((player) => player.name)).toEqual(['Alice', 'Bob']);
    const aliceAvatar = host.state.players[host.myId].avatar;
    const bobAvatar = host.state.players[guest.myId].avatar;
    expect(hostResolved.approvedBy).toEqual([
      { id: host.myId, name: 'Alice', avatar: aliceAvatar },
      { id: guest.myId, name: 'Bob', avatar: bobAvatar },
    ]);
    expect(guestResolved.approvedBy).toEqual(hostResolved.approvedBy);
    expect(host.state.activityLog.at(-1).text).toContain(`Approved by ${aliceAvatar} Alice and ${bobAvatar} Bob.`);
    const recordedText = host.state.activityLog.at(-1).text;
    guest.client.changeAvatar(bobAvatar === '🎬' ? '🍿' : '🎬');
    await flush();
    expect(host.state.activityLog.at(-1).text).toBe(recordedText);
  });

  it('shares anonymous decline rationale totals with every player after a rejected claim', async () => {
    const host = makeTrackedClient();
    const code = await host.client.hostGame('Alice', ['horror'], [], false, { horror: 50 }, 25);
    const guest = makeTrackedClient();
    await guest.client.joinGame(code, 'Bob');
    await flush();
    host.client.startGame();
    await flush();

    host.client.claim(0);
    await flush();
    guest.client.vote(host.state.pendingClaim.claimId, false, 'Not clear enough');
    await flush();

    const hostResult = host.events.find((event) => event.type === 'claimResolved' && !event.approved);
    const guestResult = guest.events.find((event) => event.type === 'claimResolved' && !event.approved);
    expect(hostResult.disagreeRationaleCounts).toEqual({ 'Not clear enough': 1 });
    expect(guestResult.disagreeRationaleCounts).toEqual({ 'Not clear enough': 1 });
    expect(hostResult.disagreeRationaleCounts).not.toHaveProperty(guest.myId);
    const entry = host.state.activityLog.at(-1);
    expect(entry.text).toContain(`${host.state.players[host.myId].avatar} Alice proposed "${hostResult.text}"`);
    expect(entry.text).toContain('did not reach majority approval. Reasons: Not clear enough (1).');
    expect(entry.text).not.toContain('Bob');
    expect(guest.state.activityLog.at(-1)).toEqual(entry);
    expect(host.state.acceptedTropes).not.toContain(hostResult.text);
  });

  it.each([
    ['mark', false, 'as happened'],
    ['mark', true, 'as a custom trope'],
    ['unmark', false, 'unmarking'],
    ['replace', false, 'replacing'],
  ])('logs unaccepted %s proposals (custom: %s) with no supplied reasons', async (kind, custom, wording) => {
    const host = makeTrackedClient();
    const code = await host.client.hostGame('Alice', ['horror'], [], false, { horror: 50 }, 25);
    const guest = makeTrackedClient();
    await guest.client.joinGame(code, 'Bob');
    host.client.startGame();
    await flush();
    const text = host.state.players[host.myId].board[0];
    host.client._startClaim(host.myId, text, kind, { custom });
    await flush();
    guest.client.vote(host.state.pendingClaim.claimId, false);
    await flush();
    const entry = host.state.activityLog.at(-1);
    expect(entry.text).toContain(wording);
    expect(entry.text).toContain(`"${text}"`);
    expect(entry.text).toContain('did not reach majority approval. No decline reasons were provided.');
    expect(guest.state.activityLog.at(-1)).toEqual(entry);
  });

  it('logs a trope proposal that times out without enough votes as unaccepted, not declined by a voter', async () => {
    const host = makeTrackedClient();
    const code = await host.client.hostGame('Alice', ['horror'], [], false, { horror: 50 }, 25);
    const guest = makeTrackedClient();
    await guest.client.joinGame(code, 'Bob');
    host.client.startGame();
    await flush();
    host.client.claim(0);
    await flush();
    vi.spyOn(Date, 'now').mockReturnValue(host.state.pendingClaim.expiresAt);
    host.client._resolveClaim(host.state.pendingClaim.claimId);
    await flush();
    expect(host.state.activityLog.at(-1).text).toContain(
      'did not reach majority approval. No decline reasons were provided.',
    );
    expect(guest.state.activityLog.at(-1)).toEqual(host.state.activityLog.at(-1));
    expect(host.state.acceptedTropes).toEqual([]);
  });

  it('keeps a submitted vote and its anonymous rationale immutable', async () => {
    const host = makeTrackedClient();
    const code = await host.client.hostGame('Alice', ['horror'], [], false, { horror: 50 }, 25);
    const guest = makeTrackedClient();
    await guest.client.joinGame(code, 'Bob');
    await flush();
    const third = makeTrackedClient();
    await third.client.joinGame(code, 'Charlie');
    await flush();
    host.client.startGame();
    await flush();

    host.client.claim(0);
    await flush();
    const claimId = host.state.pendingClaim.claimId;
    guest.client.vote(claimId, false, 'Not on screen');
    guest.client.vote(claimId, true);
    await flush();

    expect(host.state.pendingClaim.votes[guest.myId]).toBe(false);
    expect(host.state.pendingClaim.disagreeRationaleCounts).toEqual({ 'Not on screen': 1 });
    expect(host.state.pendingClaim.disagreeRationaleCounts).not.toHaveProperty(guest.myId);
    third.client.vote(claimId, false);
    await flush();

    const result = host.events.find((event) => event.type === 'claimResolved' && !event.approved);
    expect(result.disagreeRationaleCounts).toEqual({ 'Not on screen': 1 });
  });

  it('sends an empty rationale summary when a claim is declined without reasons', async () => {
    const host = makeTrackedClient();
    const code = await host.client.hostGame('Alice', ['horror'], [], false, { horror: 50 }, 25);
    const guest = makeTrackedClient();
    await guest.client.joinGame(code, 'Bob');
    await flush();
    host.client.startGame();
    await flush();

    host.client.claim(0);
    await flush();
    guest.client.vote(host.state.pendingClaim.claimId, false);
    await flush();

    const result = host.events.find((event) => event.type === 'claimResolved' && !event.approved);
    expect(result.disagreeRationaleCounts).toEqual({});
  });

  it('only counts swap-specific rationales on a trope swap vote', async () => {
    const host = makeTrackedClient();
    const code = await host.client.hostGame('Alice', ['horror'], [], false, { horror: 50 }, 25);
    const guest = makeTrackedClient();
    await guest.client.joinGame(code, 'Bob');
    await flush();
    const third = makeTrackedClient();
    await third.client.joinGame(code, 'Charlie');
    await flush();
    host.client.startGame();
    await flush();

    host.client.proposeReplace(host.state.players[host.myId].board[0], 'horror', 'general');
    await flush();
    const claimId = host.state.pendingClaim.claimId;
    guest.client.vote(claimId, false, 'Not on screen');
    third.client.vote(claimId, false, 'It could still happen');
    await flush();

    const result = host.events.find((event) => event.type === 'claimResolved' && !event.approved);
    expect(result.disagreeRationaleCounts).toEqual({ 'It could still happen': 1 });
  });

  it('merges simultaneous proposals for the same trope as automatic approvals', async () => {
    const host = makeTrackedClient();
    const code = await host.client.hostGame('Alice', ['horror'], [], false, { horror: 50 }, 25);
    const guest = makeTrackedClient();
    await guest.client.joinGame(code, 'Bob');
    await flush();
    host.client.startGame();
    await flush();

    const hostText = host.state.players[host.myId].board[0];
    const guestIndex = guest.state.players[guest.myId].board.indexOf(hostText);
    host.client.claim(0);
    await flush();
    guest.client.claim(guestIndex);
    await flush();

    expect(host.state.pendingClaim).toBeNull();
    expect(host.state.acceptedTropes).toContain(hostText);
    const resolved = host.events.find((event) => event.type === 'claimResolved' && event.approved);
    expect(resolved.proposedBy).toEqual([host.myId, guest.myId]);
    expect(host.state.activityLog.some((entry) => entry.text.includes('also proposed'))).toBe(true);
  });

  it('does not emit a terminal fully-voted claim as still pending before resolving', async () => {
    const host = makeTrackedClient();
    const code = await host.client.hostGame('Alice', ['horror'], [], false, { horror: 50 }, 25);
    const guest = makeTrackedClient();
    await guest.client.joinGame(code, 'Bob');
    await flush();
    host.client.startGame();
    await flush();

    host.client.claim(0);
    await flush();
    guest.client.vote(host.state.pendingClaim.claimId, true);
    await flush();

    const terminalPendingClaims = host.states
      .map((state) => state.pendingClaim)
      .filter((claim) => claim && Object.keys(claim.votes).length >= claim.totalPlayers);
    expect(terminalPendingClaims).toEqual([]);
  });

  it('resolves a claim as rejected when the majority votes no', async () => {
    const host = makeTrackedClient();
    const code = await host.client.hostGame('Alice', ['horror'], [], false, { horror: 50 }, 25);
    const guest = makeTrackedClient();
    await guest.client.joinGame(code, 'Bob');
    await flush();
    host.client.startGame();
    await flush();

    host.client.claim(0);
    await flush();
    const claimId = host.state.pendingClaim.claimId;
    guest.client.vote(claimId, false);
    await flush();

    expect(host.state.pendingClaim).toBeNull();
    expect(host.state.players[host.myId].marked).toEqual([]);
    expect(host.events.some((e) => e.type === 'claimResolved' && !e.approved)).toBe(true);
  });

  it('lets the claimant cancel their own pending claim', async () => {
    const host = makeTrackedClient();
    const code = await host.client.hostGame('Alice', ['horror'], [], false, { horror: 50 }, 25);
    const guest = makeTrackedClient();
    await guest.client.joinGame(code, 'Bob');
    await flush();
    host.client.startGame();
    await flush();

    // With two connected players, the claimant's own auto-yes vote alone isn't a
    // majority yet, so the claim stays pending until it's explicitly cancelled.
    host.client.claim(0);
    await flush();
    const claimId = host.state.pendingClaim.claimId;
    host.client.cancelClaim(claimId);
    await flush();

    expect(host.state.pendingClaim).toBeNull();
    expect(host.events.some((e) => e.type === 'claimCancelled')).toBe(true);
  });

  it("pre-marks a new mid-game joiner's board with tropes already accepted before they joined", async () => {
    const host = makeTrackedClient();
    // Single-genre, pool size == board size again for a fully deterministic
    // shared trope set across every player who joins.
    const code = await host.client.hostGame('Alice', ['horror'], [], false, { horror: 50 }, 25);
    host.client.startGame();
    await flush();

    const claimedText = host.state.players[host.myId].board[0];
    host.client.claim(0);
    await flush(); // host is the only connected player, so majority is reached immediately

    expect(host.state.acceptedTropes).toContain(claimedText);

    const latecomer = makeTrackedClient();
    const joinResult = await latecomer.client.joinGame(code, 'Charlie');
    expect(joinResult).toEqual({ needsApproval: true });
    await flush();

    expect(host.state.pendingJoinRequest).toMatchObject({ name: 'Charlie' });
    host.client.approveJoinRequest();
    await flush();
    await waitForRelayEvent(latecomer, 'joinApproved');

    expect(latecomer.state).not.toBeNull();
    const latecomerIdx = latecomer.state.players[latecomer.myId].board.indexOf(claimedText);
    expect(latecomerIdx).toBeGreaterThanOrEqual(0);
    expect(latecomer.state.players[latecomer.myId].marked).toContain(latecomerIdx);
  });

  it('lets the host deny a mid-game join request without rotating the code', async () => {
    const host = makeTrackedClient();
    const code = await host.client.hostGame('Alice', ['horror'], [], false, { horror: 50 }, 25);
    host.client.startGame();
    await flush();

    const latecomer = makeTrackedClient();
    const joinResult = await latecomer.client.joinGame(code, 'Eve');
    expect(joinResult).toEqual({ needsApproval: true });
    await flush();

    host.client.denyJoinRequest(false);
    await flush();
    await waitForRelayEvent(latecomer, 'joinDenied');

    expect(host.state.code).toBe(code);
    expect(host.state.pendingJoinRequest).toBeNull();
    expect(latecomer.events.some((e) => e.type === 'joinDenied')).toBe(true);
    expect(Object.values(host.state.players)).toHaveLength(1);
  });

  it('lets the host deny a mid-game join request AND rotate the game code', async () => {
    const host = makeTrackedClient();
    const code = await host.client.hostGame('Alice', ['horror'], [], false, { horror: 50 }, 25);
    host.client.startGame();
    await flush();

    const latecomer = makeTrackedClient();
    await latecomer.client.joinGame(code, 'Eve');
    await flush();

    host.client.denyJoinRequest(true);
    await flush();
    await waitForRelayEvent(latecomer, 'joinDenied');

    expect(host.state.code).not.toBe(code);
    expect(latecomer.events.some((e) => e.type === 'joinDenied')).toBe(true);
  });

  it('cleans up a pending join when host approval times out', async () => {
    const latecomer = makeTrackedClient();
    vi.useFakeTimers();
    try {
      latecomer.client.code = 'BINGO';
      latecomer.client.myId = 'player-id';
      latecomer.client.joinLifecycle.options.joinTimeoutMs = 1_000;
      latecomer.client._pendingJoin = { awaitingApproval: true };
      const relayRequest = vi.spyOn(latecomer.client, '_relayRequest').mockResolvedValue({ status: 'pending' });

      const watching = latecomer.client._watchJoinApproval('BINGO', 'player-id', 'Eve');
      await vi.advanceTimersByTimeAsync(1_000);
      await watching;

      expect(latecomer.events).toContainEqual(
        expect.objectContaining({ type: 'joinDenied', reason: 'The host did not respond in time.' }),
      );
      expect(latecomer.client._destroyed).toBe(true);
      expect(relayRequest).toHaveBeenCalledWith('cancel-join', { code: 'BINGO', playerId: 'player-id' });
    } finally {
      latecomer.client.destroy();
    }
  });

  it('rejects a second concurrent join request while one is already pending', async () => {
    const host = makeTrackedClient();
    const code = await host.client.hostGame('Alice', ['horror'], [], false, { horror: 50 }, 25);
    host.client.startGame();
    await flush();

    const first = makeTrackedClient();
    const second = makeTrackedClient();
    await first.client.joinGame(code, 'Eve');
    await flush();
    const secondResultPromise = second.client.joinGame(code, 'Mallory');
    // Attach the rejection assertion in the same tick the promise is created so it's
    // never briefly "unhandled" while the fake bus delivers the rejection asynchronously.
    await expect(secondResultPromise).rejects.toThrow(/already waiting/i);
  });

  it('kicks a player and rotates the code, notifying the kicked player', async () => {
    const host = makeTrackedClient();
    const code = await host.client.hostGame('Alice', ['horror'], [], false, { horror: 50 }, 25);
    const guest = makeTrackedClient();
    await guest.client.joinGame(code, 'Bob');
    await flush();

    host.client.kickPlayer(guest.myId);
    await flush();

    expect(host.state.code).not.toBe(code);
    expect(Object.values(host.state.players)).toHaveLength(1);
    expect(guest.events.some((e) => e.type === 'kicked')).toBe(true);
  });

  it('proposes and approves a mid-game wager change (add + remove) for only the proposer', async () => {
    const host = makeTrackedClient();
    await host.client.hostGame('Alice', ['horror'], [], false, { horror: 50 }, 25);
    host.client.setWager([0, 1]);
    await flush();
    host.client.startGame();
    await flush();

    host.client.proposeWagerChange([2], [0]);
    await flush();

    // Host is the only connected player, so their own auto-yes vote is
    // already a majority and the change resolves immediately.
    expect(host.state.pendingClaim).toBeNull();
    expect(host.state.players[host.myId].wagered.sort()).toEqual([1, 2]);
  });

  it('rejects hosting without a name', async () => {
    const host = makeTrackedClient();
    await expect(host.client.hostGame('', ['horror'], [], false, { horror: 50 }, 25)).rejects.toThrow(
      /enter your name/i,
    );
  });

  it('falls back to a default genre when given an invalid genre selection', async () => {
    const host = makeTrackedClient();
    await host.client.hostGame('Alice', ['not-a-real-genre'], [], false, {}, 25);
    expect(host.state.genres).toEqual(['horror']);
  });

  it('deals the proposer a fresh board when a board swap is approved', async () => {
    const host = makeTrackedClient();
    const code = await host.client.hostGame('Alice', ['horror'], [], false, { horror: 50 }, 40);
    const guest = makeTrackedClient();
    await guest.client.joinGame(code, 'Bob');
    await flush();
    host.client.setWager([1, 2]);
    await flush();
    host.client.startGame();
    await flush();

    const oldBoard = [...host.state.players[host.myId].board];
    const guestBoard = [...guest.state.players[guest.myId].board];

    host.client.proposeBoardSwap();
    await flush();
    expect(host.state.pendingClaim.kind).toBe('reroll');

    guest.client.vote(guest.state.pendingClaim.claimId, true);
    await flush();

    const newBoard = host.state.players[host.myId].board;
    expect(newBoard).toHaveLength(25);
    expect(new Set(newBoard).size).toBe(25);
    expect(newBoard).not.toEqual(oldBoard);
    expect(newBoard.every((text) => host.state.tropePool.includes(text))).toBe(true);
    // Only the proposer is re-dealt.
    expect(guest.state.players[guest.myId].board).toEqual(guestBoard);
    // Wagers pointed at the old layout, so they're cleared for re-placement.
    expect(host.state.players[host.myId].wagered).toEqual([]);
    expect(host.events.some((e) => e.type === 'claimResolved' && e.kind === 'reroll' && e.approved)).toBe(true);
  });

  it('keeps already-accepted tropes marked on a freshly dealt board', async () => {
    const host = makeTrackedClient();
    const code = await host.client.hostGame('Alice', ['horror'], [], false, { horror: 50 }, 25);
    const guest = makeTrackedClient();
    await guest.client.joinGame(code, 'Bob');
    await flush();
    host.client.startGame();
    await flush();

    const acceptedText = host.state.players[host.myId].board[0];
    host.client.claim(0);
    await flush();
    guest.client.vote(guest.state.pendingClaim.claimId, true);
    await flush();
    expect(host.state.acceptedTropes).toContain(acceptedText);

    host.client.proposeBoardSwap();
    await flush();
    guest.client.vote(guest.state.pendingClaim.claimId, true);
    await flush();

    const me = host.state.players[host.myId];
    expect(me.marked).toContain(me.board.indexOf(acceptedText));
  });

  it('leaves the board untouched when a board swap is voted down', async () => {
    const host = makeTrackedClient();
    const code = await host.client.hostGame('Alice', ['horror'], [], false, { horror: 50 }, 40);
    const guest = makeTrackedClient();
    await guest.client.joinGame(code, 'Bob');
    await flush();
    host.client.startGame();
    await flush();

    const oldBoard = [...host.state.players[host.myId].board];
    host.client.proposeBoardSwap();
    await flush();
    guest.client.vote(guest.state.pendingClaim.claimId, false);
    await flush();

    expect(host.state.pendingClaim).toBeNull();
    expect(host.state.players[host.myId].board).toEqual(oldBoard);
  });

  it('approves or declines a lobby board swap correctly', async () => {
    const host = makeTrackedClient();
    const guest = makeTrackedClient();
    try {
      const code = await host.client.hostGame('Alice', ['horror'], [], true, {}, 40);
      await guest.client.joinGame(code, 'Bob');
      await flush();
      await guest.client.setWager([0]);
      await guest.client.setReady(true);
      await host.client.setReady(true);
      await flush();
      const oldBoard = [...guest.state.players[guest.myId].board];
      const hostBoard = [...host.state.players[host.myId].board];
      await guest.client.proposeBoardSwap();
      await flush();
      expect(host.state.pendingClaim.kind).toBe('reroll');
      expect(host.state.players[guest.myId].board).toEqual(oldBoard);
      await host.client.vote(host.state.pendingClaim.claimId, false);
      await flush();
      expect(guest.state.players[guest.myId]).toMatchObject({ board: oldBoard, wagered: [0], ready: true });

      await guest.client.proposeBoardSwap();
      await flush();
      await host.client.vote(host.state.pendingClaim.claimId, true);
      await flush();
      const player = guest.state.players[guest.myId];
      expect(player.board).toHaveLength(25);
      expect(player.board).not.toEqual(oldBoard);
      expect(player.board[12]).toBe('FREE SPACE');
      expect(player.marked).toEqual([12]);
      expect(player.wagered).toEqual([]);
      expect(player.ready).toBe(false);
      expect(host.state.players[host.myId]).toMatchObject({ board: hostBoard, ready: true });
      expect(guest.state.activityLog.at(-1).text).toContain('was dealt a fresh board');
    } finally {
      host.client.destroy();
      guest.client.destroy();
    }
  });

  it('applies a solo lobby board swap immediately', async () => {
    const host = makeTrackedClient();
    try {
      await host.client.hostGame('Alice', ['horror'], [], false, {}, 40);
      await flush();
      await host.client.setWager([0]);
      await host.client.setReady(true);
      await host.client.proposeBoardSwap();
      await flush();
      expect(host.state.pendingClaim).toBeNull();
      expect(host.state.players[host.myId]).toMatchObject({ wagered: [], ready: false });
    } finally {
      host.client.destroy();
    }
  });

  it('rejects a wager submitted for an old board after a re-deal', async () => {
    const host = makeTrackedClient();
    try {
      await host.client.hostGame('Alice', ['horror'], [], false, {}, 40);
      const state = structuredClone(host.state);
      const oldBoard = [...state.players[host.myId].board];
      [state.players[host.myId].board[0], state.players[host.myId].board[1]] = [oldBoard[1], oldBoard[0]];
      const result = applyServerGameAction(state, host.myId, { t: 'setWager', indices: [0], board: oldBoard });
      expect(result.state.players[host.myId].wagered).toEqual([]);
      expect(result.messages).toContainEqual(
        expect.objectContaining({
          t: 'proposalRejected',
          to: host.myId,
          message: expect.stringContaining('board changed'),
        }),
      );
    } finally {
      host.client.destroy();
    }
  });

  it('does not allow an accepted trope to be proposed for replacement', async () => {
    const host = makeTrackedClient();
    const code = await host.client.hostGame('Alice', ['horror'], [], false, { horror: 50 }, 40);
    const guest = makeTrackedClient();
    await guest.client.joinGame(code, 'Bob');
    await flush();
    host.client.startGame();
    await flush();

    const oldText = host.state.players[host.myId].board[0];
    host.client.state.acceptedTropes = [oldText];
    await host.client._send({ t: 'state', state: host.client.state });

    host.client.proposeReplace(oldText, 'horror', 'general');
    await flush();
    expect(host.state.pendingClaim).toBeNull();
    expect(host.state.pendingReplacement).toBeNull();
  });

  it('rejects a stale concurrent co-host snapshot and restores the committed winner', async () => {
    const host = makeTrackedClient();
    const code = await host.client.hostGame('Alice', ['horror'], [], false, { horror: 50 }, 25);
    const guest = makeTrackedClient();
    await guest.client.joinGame(code, 'Bob');
    await flush();
    host.client.addHost(guest.myId);
    await flush();

    const expectedRevision = host.client.state.serverRevision;
    expect(guest.client.state.serverRevision).toBe(expectedRevision);
    const winningState = structuredClone(host.client.state);
    winningState.players[host.myId].name = 'Alice concurrent update';
    const staleState = structuredClone(guest.client.state);
    staleState.players[guest.myId].name = 'Bob stale update';

    const [winningResult, staleResult] = await Promise.all([
      host.client._send({ t: 'state', state: winningState }),
      guest.client._send({ t: 'state', state: staleState }),
    ]);
    await flush();

    expect(winningResult).toMatchObject({ ok: true, revision: expectedRevision + 1 });
    expect(staleResult).toBeNull();
    expect(guest.events.some((event) => event.type === 'stateConflict')).toBe(true);
    expect(host.client.state.players[host.myId].name).toBe('Alice concurrent update');
    expect(host.client.state.players[guest.myId].name).toBe('Bob');
    expect(guest.client.state).toEqual(host.client.state);
  });
});

describe('GameClient connection stability', () => {
  beforeEach(() => {
    resetFakeSupabase();
    sessionStorage.clear();
    localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  // Sets up a started two-player game and hands back both tracked clients,
  // plus the host's saved session (the guest's join overwrites it in the
  // shared sessionStorage, so capture it while it's still the host's).
  async function twoPlayerGame() {
    const host = makeTrackedClient();
    const code = await host.client.hostGame('Alice', ['horror'], [], false, { horror: 50 }, 25);
    const hostSession = sessionStorage.getItem('movie-bingo-session');
    const guest = makeTrackedClient();
    await guest.client.joinGame(code, 'Bob');
    await flush();
    host.client.startGame();
    await flush();
    return { host, guest, code, hostSession };
  }

  it('does not mark a peer disconnected the moment their connection drops', async () => {
    const { host, guest } = await twoPlayerGame();

    guest.client.channel.simulateDrop();
    await flush();

    expect(host.state.players[guest.myId].connected).toBe(true);
  });

  it('marks a peer disconnected only after the grace period elapses', async () => {
    vi.useFakeTimers();
    const host = makeTrackedClient();
    const code = await host.client.hostGame('Alice', ['horror'], [], false, { horror: 50 }, 25);
    const guest = makeTrackedClient();
    const joined = guest.client.joinGame(code, 'Bob');
    await vi.advanceTimersByTimeAsync(50);
    await joined;

    guest.client.channel.simulateDrop();
    await vi.advanceTimersByTimeAsync(30000);
    expect(host.state.players[guest.myId].connected).toBe(true);

    await vi.advanceTimersByTimeAsync(120000);
    expect(host.state.players[guest.myId].connected).toBe(false);
  });

  it('cancels a pending disconnect as soon as the peer is heard from again', async () => {
    vi.useFakeTimers();
    const host = makeTrackedClient();
    const code = await host.client.hostGame('Alice', ['horror'], [], false, { horror: 50 }, 25);
    const guest = makeTrackedClient();
    const joined = guest.client.joinGame(code, 'Bob');
    await vi.advanceTimersByTimeAsync(50);
    await joined;

    guest.client.channel.simulateDrop();
    await vi.advanceTimersByTimeAsync(30000);

    // The guest comes back before the grace period is up.
    guest.client._checkConnection();
    await vi.advanceTimersByTimeAsync(200000);

    expect(host.state.players[guest.myId].connected).toBe(true);
  });

  it('restores a rejoining host to connected and back in charge', async () => {
    const { host, guest, hostSession } = await twoPlayerGame();
    const hostId = host.myId;

    // The host drops, but the authenticated guest does not inherit host rights.
    host.client.channel.simulateDrop();
    guest.client._markDisconnected(hostId);
    await flush();
    expect(guest.state.players[hostId].connected).toBe(false);
    expect(guest.client.isHost()).toBe(false);

    sessionStorage.setItem('movie-bingo-session', hostSession);
    const returning = makeTrackedClient();
    returning.setAuthUserId(host.authUserId);
    await returning.client.rejoinGame();
    await flush();

    expect(returning.state.players[hostId].connected).toBe(true);
    expect(returning.client.isHost()).toBe(true);
    expect(guest.client.isHost()).toBe(false);
  });

  it('restores an active claim prompt when a player reconnects mid-vote', async () => {
    const { host, guest } = await twoPlayerGame();
    const text = host.state.players[host.myId].board[0];
    host.client.claim(0);
    await flush();
    expect(host.state.pendingClaim?.text).toBe(text);

    guest.client.destroy();
    const returning = makeTrackedClient();
    returning.setAuthUserId(guest.authUserId);
    await returning.client.rejoinGame();

    expect(returning.state.pendingClaim?.text).toBe(text);
    expect(returning.state.pendingClaim?.kind).toBe('mark');
    expect(returning.state.pendingClaim?.votes[host.myId]).toBe(true);
  });

  it('keeps the same channel when realtime-js rejoins it by itself after a blip', async () => {
    const { host } = await twoPlayerGame();
    const channel = host.client.channel;
    vi.useFakeTimers();

    channel.simulateStatus('CHANNEL_ERROR');
    expect(host.events.at(-1)).toEqual({ type: 'connectionStatus', status: 'disconnected' });
    expect(host.client._reconnectTimer).not.toBeNull();

    channel.simulateStatus('SUBSCRIBED');
    expect(host.events.at(-1)).toEqual({ type: 'connectionStatus', status: 'connected' });
    expect(host.client._reconnectTimer).toBeNull();

    await vi.advanceTimersByTimeAsync(30000);
    expect(host.client.channel).toBe(channel);
  });

  it('replaces a silently dead joined channel and restores state missed while backgrounded', async () => {
    const { host, guest } = await twoPlayerGame();
    const oldChannel = guest.client.channel;
    oldChannel.simulateDrop();
    oldChannel.state = 'joined';
    host.client.changeName('Alice updated');
    await flush();
    expect(guest.state.players[host.myId].name).toBe('Alice');

    await guest.client._checkConnection();
    await flush();

    expect(guest.client.channel).not.toBe(oldChannel);
    expect(guest.state.players[host.myId].name).toBe('Alice updated');
    host.client.changeName('Alice online');
    await flush();
    expect(guest.state.players[host.myId].name).toBe('Alice online');
  });

  it('recovers when the old channel rejoins by itself while a foreground reconnect is in flight', async () => {
    const { host, guest } = await twoPlayerGame();
    const oldChannel = guest.client.channel;
    oldChannel.simulateStatus('CHANNEL_ERROR');
    const recovery = guest.client._checkConnection();
    oldChannel.simulateStatus('SUBSCRIBED');
    await recovery;
    await flush();

    expect(guest.client.channel).not.toBe(oldChannel);
    expect(guest.events.filter((event) => event.type === 'connectionStatus').at(-1).status).toBe('connected');
    expect(guest.client._reconnectTimer).toBeNull();
    host.client.changeName('Alice back');
    await flush();
    expect(guest.state.players[host.myId].name).toBe('Alice back');
  });

  it('does not replace a healthy channel when the page regains focus', async () => {
    const { guest } = await twoPlayerGame();
    const createChannel = vi.spyOn(guest.client.supabase, 'channel');
    guest.client.supabase.realtime = { isConnected: () => true };

    await guest.client._checkConnection();

    expect(createChannel).not.toHaveBeenCalled();
  });

  it('uses server presence instead of publishing full snapshots for modern reconnect announcements', async () => {
    const { host, guest } = await twoPlayerGame();
    const requests = vi.spyOn(host.client.supabase.functions, 'invoke');
    await host.client._announceSelf();
    await flush();

    expect(requests.mock.calls.some(([, options]) => options.body.operation === 'heartbeat')).toBe(true);
    expect(requests.mock.calls.some(([, options]) => options.body.message?.t === 'state')).toBe(false);
    const text = guest.state.players[guest.myId].board[0];
    await guest.client.claim(0);
    await flush();
    await host.client.vote(host.state.pendingClaim.claimId, true);
    await flush();
    expect(host.state.acceptedTropes).toContain(text);
    expect(guest.state.acceptedTropes).toContain(text);
    expect(host.events).not.toContainEqual({ type: 'stateConflict' });
    expect(guest.events).not.toContainEqual({ type: 'stateConflict' });
  });

  it('does not publish client presence snapshots when modern players disconnect or return', async () => {
    const { host, guest } = await twoPlayerGame();
    const requests = vi.spyOn(host.client.supabase.functions, 'invoke');
    guest.client.channel.simulateDrop();
    host.client._markDisconnected(guest.myId);
    await flush();
    host.client._notePeerAlive(guest.myId);
    await flush();

    expect(requests.mock.calls.some(([, options]) => options.body.message?.t === 'state')).toBe(false);
    expect(host.events).not.toContainEqual({ type: 'stateConflict' });
  });

  it('coalesces overlapping foreground recovery attempts', async () => {
    const { guest } = await twoPlayerGame();
    const createChannel = vi.spyOn(guest.client.supabase, 'channel');
    await Promise.all([
      guest.client._checkConnection(),
      guest.client._checkConnection(),
      guest.client._checkConnection(),
    ]);
    expect(createChannel).toHaveBeenCalledOnce();
  });

  it('jitters reconnect retries to avoid synchronized recovery requests', async () => {
    const host = makeTrackedClient();
    host.client.state = { players: { [host.client.myId]: { id: host.client.myId } } };
    host.client.code = 'ABCD';
    host.client._reconnect = vi.fn();
    vi.spyOn(Math, 'random').mockReturnValue(0);
    vi.useFakeTimers();

    host.client._scheduleReconnect();
    await vi.advanceTimersByTimeAsync(499);
    expect(host.client._reconnect).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(1);
    expect(host.client._reconnect).toHaveBeenCalledOnce();
  });

  it('does not resubscribe when destroyed during foreground recovery', async () => {
    const { guest } = await twoPlayerGame();
    let releaseRequest;
    const invoke = guest.client.supabase.functions.invoke.bind(guest.client.supabase.functions);
    vi.spyOn(guest.client.supabase.functions, 'invoke').mockImplementationOnce(
      (...args) =>
        new Promise((resolve) => {
          releaseRequest = () => resolve(invoke(...args));
        }),
    );
    const createChannel = vi.spyOn(guest.client.supabase, 'channel');
    const recovery = guest.client._checkConnection();
    await flush();
    guest.client.destroy();
    releaseRequest();
    await recovery;
    expect(createChannel).not.toHaveBeenCalled();
  });

  it('can pause automatic reconnect attempts and resume them on demand', async () => {
    const host = makeTrackedClient();
    host.client.state = { players: { [host.client.myId]: { id: host.client.myId } } };
    host.client.code = 'ABCD';
    host.client.channel = { state: 'closed' };
    host.client._reconnect = vi.fn();

    vi.useFakeTimers();
    host.client._scheduleReconnect();
    expect(host.client._reconnectTimer).not.toBeNull();
    host.client.cancelReconnect();
    expect(host.client._reconnectTimer).toBeNull();

    await vi.advanceTimersByTimeAsync(20000);
    expect(host.client._reconnectTimer).toBeNull();

    host.client.retryReconnect();
    expect(host.client._reconnect).toHaveBeenCalledOnce();
    expect(host.client._reconnectPaused).toBe(false);
  });

  // The old failure mode: everyone else still considered the host connected, so
  // no client satisfied isHost() to answer, and the rejoin timed out.
  it('answers a host rejoin even while peers still consider that host connected', async () => {
    const { host, guest, hostSession } = await twoPlayerGame();
    const hostId = host.myId;

    host.client.channel.simulateDrop();
    await flush();
    expect(guest.state.players[hostId].connected).toBe(true);
    expect(guest.client.isHost()).toBe(false);

    sessionStorage.setItem('movie-bingo-session', hostSession);
    const returning = makeTrackedClient();
    returning.setAuthUserId(host.authUserId);
    await expect(returning.client.rejoinGame()).resolves.toBeUndefined();
    expect(returning.client.isHost()).toBe(true);
  });

  it('clears reconnect data for every player when the host ends the game', async () => {
    const { host, guest } = await twoPlayerGame();

    host.client.declareGameOver();
    await flush();

    expect(host.state.gameOver).toBe(true);
    expect(guest.state.gameOver).toBe(true);
    expect(GameClient.getSavedSession()).toBeNull();
    expect(GameClient.getSavedSnapshot()).toBeNull();
  });

  it('restarts the session expiry countdown when the host updates its lifetime', async () => {
    const host = makeTrackedClient();
    await host.client.hostGame('Alice', ['horror'], [], false, { horror: 50 }, 25);
    const previousExpiry = host.state.sessionExpiresAt;

    host.client.updateSessionLifetime(true, 168);
    await flush();

    expect(host.state.sessionExtended).toBe(true);
    expect(host.state.sessionLifetimeHours).toBe(168);
    expect(host.state.sessionExpiresAt).toBeGreaterThan(previousExpiry);
  });

  it('lets the host resume an ended game for after-credits tropes', async () => {
    const { host, guest } = await twoPlayerGame();

    host.client.declareGameOver();
    await flush();
    expect(host.state.gameOver).toBe(true);
    expect(GameClient.getSavedSession()).toBeNull();

    host.client.resumeGame();
    await flush();

    expect(host.state.gameOver).toBe(false);
    expect(guest.state.gameOver).toBe(false);
    expect(host.events.some((event) => event.type === 'gameResumed')).toBe(true);
    expect(guest.events.some((event) => event.type === 'gameResumed')).toBe(true);
    expect(host.state.activityLog.at(-1).text).toBe('▶️ The game was resumed for extra tropes.');
    expect(GameClient.getSavedSession()).toMatchObject({ code: host.state.code });
    expect(GameClient.getSavedSnapshot(host.state.code)?.state.gameOver).toBe(false);

    host.client.claim(0);
    await flush();
    expect(host.state.pendingClaim).not.toBeNull();
    expect(guest.state.pendingClaim?.kind).toBe('mark');
  });

  it('lets a host add another connected player as a host', async () => {
    const { host, guest } = await twoPlayerGame();

    host.client.addHost(guest.myId);
    await flush();

    expect(host.client.isHost()).toBe(true);
    expect(guest.client.isHost()).toBe(true);
    expect(guest.state.hostIds).toEqual([host.myId, guest.myId]);
    expect(guest.events).toContainEqual(
      expect.objectContaining({ type: 'hostAdded', byName: 'Alice', byAvatar: host.state.players[host.myId].avatar }),
    );
  });

  it('lets a host resign while another host remains', async () => {
    const { host, guest } = await twoPlayerGame();
    host.client.addHost(guest.myId);
    await flush();

    host.client.resignHost();
    await flush();

    expect(host.client.isHost()).toBe(false);
    expect(guest.client.isHost()).toBe(true);
    expect(guest.state.hostIds).toEqual([guest.myId]);
  });

  it('lets a newly added host add another host', async () => {
    const host = makeTrackedClient();
    const code = await host.client.hostGame('Alice', ['horror'], [], false, { horror: 50 }, 25);
    const firstGuest = makeTrackedClient();
    await firstGuest.client.joinGame(code, 'Bob');
    const secondGuest = makeTrackedClient();
    await secondGuest.client.joinGame(code, 'Charlie');
    await flush();

    host.client.addHost(firstGuest.myId);
    await flush();
    firstGuest.client.addHost(secondGuest.myId);
    await flush();

    expect(secondGuest.state.hostIds).toEqual([host.myId, firstGuest.myId, secondGuest.myId]);
    expect(secondGuest.client.isHost()).toBe(true);
  });

  it('applies a host-proposed profile change only when the target accepts it', async () => {
    const { host, guest } = await twoPlayerGame();

    host.client.proposeProfileChange(guest.myId, 'Robert', '🎬');
    await flush();
    expect(guest.state.pendingProfileChanges[guest.myId]).toMatchObject({
      name: 'Robert',
      avatar: '🎬',
      proposedBy: 'Alice',
    });
    expect(guest.state.players[guest.myId].name).toBe('Bob');

    guest.client.respondToProfileChange(true);
    await flush();
    expect(host.state.players[guest.myId]).toMatchObject({ name: 'Robert', avatar: '🎬' });
    expect(host.state.pendingProfileChanges[guest.myId]).toBeUndefined();
  });

  it('leaves a player profile unchanged when they decline a host proposal', async () => {
    const { host, guest } = await twoPlayerGame();
    const originalProfile = {
      name: host.state.players[guest.myId].name,
      avatar: host.state.players[guest.myId].avatar,
    };

    host.client.proposeProfileChange(guest.myId, 'Robert', '🎬');
    await flush();
    guest.client.respondToProfileChange(false);
    await flush();

    expect(host.state.players[guest.myId]).toMatchObject(originalProfile);
    expect(host.state.pendingProfileChanges[guest.myId]).toBeUndefined();
  });

  it('allows a non-coordinator host to perform host-only actions', async () => {
    const { host, guest } = await twoPlayerGame();
    host.client.addHost(guest.myId);
    await flush();

    guest.client.resetGame(['comedy'], [], false, { comedy: 50 }, 25);
    await flush();

    expect(host.state.genres).toEqual(['comedy']);
    expect(guest.state.genres).toEqual(['comedy']);
    expect(host.state.started).toBe(false);
  });

  it('does not overwrite a co-host snapshot committed first at the same server revision', async () => {
    const host = makeTrackedClient();
    const code = await host.client.hostGame('Alice', ['horror'], [], false, { horror: 50 }, 25);
    const guest = makeTrackedClient();
    await guest.client.joinGame(code, 'Bob');
    const observer = makeTrackedClient();
    await observer.client.joinGame(code, 'Casey');
    await flush();
    expect(observer.client.channel?.state).toBe('joined');
    expect(observer.myId).not.toBe(guest.myId);
    const observerMessages = vi.spyOn(observer.client, '_onMessage');
    host.client.addHost(guest.myId);
    await flush();
    const expectedRevision = host.client.state.serverRevision;
    expect(guest.client.state.serverRevision).toBe(expectedRevision);

    host.client.state.players[host.myId].name = 'Winning host snapshot';
    const staleGuestSnapshot = structuredClone(guest.client.state);
    staleGuestSnapshot.players[guest.myId].name = 'Stale co-host snapshot';
    const [winner, stale] = await Promise.all([
      host.client._send({ t: 'state', state: host.client.state }),
      guest.client._send({ t: 'state', state: staleGuestSnapshot }),
    ]);
    await flush();

    expect(winner).toMatchObject({ ok: true, revision: expectedRevision + 1 });
    expect(stale).toBeNull();
    expect(observerMessages).toHaveBeenCalledWith(expect.objectContaining({ t: 'stateConflict' }));
    expect(guest.events.some((event) => event.type === 'stateConflict')).toBe(true);
    expect(observer.events).not.toContainEqual({ type: 'stateConflict' });
    expect(host.state.players[host.myId].name).toBe('Winning host snapshot');
    expect(host.state.players[guest.myId].name).toBe('Bob');
    expect(guest.state).toEqual(host.state);
    expect(observer.state).toEqual(host.state);
  });

  it('records completed marathon scores when the host resets a started game', async () => {
    const host = makeTrackedClient();
    await host.client.hostGame('Alice', ['horror'], [], false, { horror: 50 }, 25);
    host.client.startGame();
    await flush();
    host.client.state.acceptedTropes = [host.client.state.players[host.myId].board[0]];
    host.client.state.players[host.myId].marked = [0];

    host.client.resetGame(['horror'], [], false, { horror: 50 }, 25, [], {}, {}, null);
    await flush();

    expect(host.state.marathon.watches).toHaveLength(1);
    expect(host.state.marathon.watches[0].players[0]).toMatchObject({
      id: host.myId,
      tropes: 1,
      bingos: 0,
      wagerHits: 0,
    });
    expect(host.state.marathon.watches[0].players[0]).not.toHaveProperty('points');
    expect(host.state.started).toBe(false);
  });

  it('does not allow the final host to resign', async () => {
    const { host } = await twoPlayerGame();

    host.client.resignHost();
    await flush();

    expect(host.state.hostIds).toEqual([host.myId]);
    expect(host.client.isHost()).toBe(true);
  });

  it('restores a disconnected board onto a new seat and removes the abandoned seat', async () => {
    const host = makeTrackedClient();
    const code = await host.client.hostGame('Host', ['horror'], [], false, { horror: 50 }, 25);
    const oldPlayer = makeTrackedClient();
    await oldPlayer.client.joinGame(code, 'Casey');
    const replacement = makeTrackedClient();
    await replacement.client.joinGame(code, 'Casey');
    await flush();
    host.client.startGame();
    await flush();

    const oldId = oldPlayer.myId;
    const newId = replacement.myId;
    const oldSeat = host.state.players[oldId];
    const newSeat = host.state.players[newId];
    oldSeat.connected = false;
    oldSeat.marked = [0, 4];
    oldSeat.wagered = [3];
    host.client.state.calls[oldId] = oldSeat.board[5];
    host.client.state.callStats[oldId] = { made: 2, correct: 1 };
    host.client.state.callHistory[oldId] = [
      { id: 'old-scored', text: oldSeat.board[0], status: 'scored' },
      { id: 'old-active', text: oldSeat.board[5], status: 'active' },
    ];
    host.client.state.acceptedCalls[oldSeat.board[0]] = [{ id: oldId, name: oldSeat.name, avatar: oldSeat.avatar }];
    const originalBoard = [...oldSeat.board];
    const replacementName = newSeat.name;
    const replacementAvatar = newSeat.avatar;

    host.client.restoreDisconnectedBoard(newId, oldId);
    await flush();

    expect(host.state.players[oldId]).toBeUndefined();
    expect(host.state.seatOrder).not.toContain(oldId);
    expect(host.state.players[newId]).toMatchObject({
      name: replacementName,
      avatar: replacementAvatar,
      board: originalBoard,
      marked: [0, 4],
      wagered: [3],
    });
    expect(host.state.calls[newId]).toBe(originalBoard[5]);
    expect(host.state.calls[oldId]).toBeUndefined();
    expect(host.state.callStats[newId]).toEqual({ made: 2, correct: 1 });
    expect(host.state.callHistory[newId].map((call) => call.status)).toEqual(['scored', 'active']);
    expect(host.state.callHistory[oldId]).toBeUndefined();
    expect(host.state.acceptedCalls[originalBoard[0]][0].id).toBe(newId);
  });

  it('uses Reconnect, not a new Join, to reclaim a disconnected seat', async () => {
    const { host, guest } = await twoPlayerGame();
    const guestId = guest.myId;

    guest.client.channel.simulateDrop();
    host.client._markDisconnected(guestId);
    await flush();

    expect(host.state.players[guestId].connected).toBe(false);

    const returning = makeTrackedClient();
    returning.setAuthUserId(guest.authUserId);
    returning.client.myId = guestId;
    await returning.client.rejoinGame();
    await flush();

    expect(returning.state.players[guestId].connected).toBe(true);
    expect(returning.state.players[guestId].name).toBe('Bob');
    expect(returning.myId).toBe(guestId);
  });

  it('offers disconnected seats to a returning tab with the same Auth identity', async () => {
    const host = makeTrackedClient();
    const code = await host.client.hostGame('Alice', ['horror'], [], false, { horror: 50 }, 25);
    const guest = makeTrackedClient();
    const returning = makeTrackedClient();
    try {
      await guest.client.joinGame(code, 'Bob');
      guest.client.setWager([0, 1]);
      await flush();
      const guestId = guest.myId;
      const original = structuredClone(host.state.players[guestId]);
      guest.client.channel.simulateDrop();
      host.client._markDisconnected(guestId);
      // The relay persists the disconnect on the next action after the seat goes stale.
      setFakePlayerLastSeen(code, guestId, Date.now() - 180_000);
      await host.client.setReady(true);
      await flush();

      returning.setAuthUserId(guest.authUserId);
      const choice = await returning.client.joinGame(code, 'Bob on another tab');
      expect(choice).toMatchObject({ needsChoice: true, allowNew: true });
      expect(choice.options).toContainEqual(expect.objectContaining({ id: guestId, name: 'Bob' }));

      await returning.client.claimDisconnectedSeat(guestId, 'Bob restored');
      await flush();
      expect(returning.myId).toBe(guestId);
      expect(host.state.players[guestId]).toMatchObject({
        name: 'Bob restored',
        board: original.board,
        marked: original.marked,
        wagered: original.wagered,
        connected: true,
      });
    } finally {
      host.client.destroy();
      guest.client.destroy();
      returning.client.destroy();
    }
  });

  it('lets a joiner skip disconnected-seat offers and join as a new player', async () => {
    const host = makeTrackedClient();
    const code = await host.client.hostGame('Alice', ['horror'], [], false, { horror: 50 }, 25);
    const guest = makeTrackedClient();
    const newcomer = makeTrackedClient();
    try {
      await guest.client.joinGame(code, 'Bob');
      await flush();
      const guestId = guest.myId;
      guest.client.channel.simulateDrop();
      host.client._markDisconnected(guestId);
      await flush();

      const choice = await newcomer.client.joinGame(code, 'Casey');
      expect(choice).toMatchObject({ needsChoice: true, allowNew: true });
      const result = await newcomer.client.confirmNewJoin(choice.name);
      await flush();

      expect(result).toEqual({ needsApproval: false });
      expect(Object.values(host.state.players).map((player) => player.name)).toEqual(['Alice', 'Bob', 'Casey']);
      expect(host.state.players[guestId].connected).toBe(false);
      expect(host.state.players[newcomer.myId].connected).toBe(true);
    } finally {
      host.client.destroy();
      guest.client.destroy();
      newcomer.client.destroy();
    }
  });

  it('does not let a new Join reuse a fabricated occupied player ID', async () => {
    const { host, guest, code } = await twoPlayerGame();
    const attacker = makeTrackedClient();
    attacker.client.myId = host.myId;

    const result = await attacker.client.joinGame(code, 'Impersonator');
    await flush();

    expect(result.needsApproval).toBe(true);
    expect(attacker.myId).not.toBe(host.myId);
    expect(host.state.players[host.myId].name).toBe('Alice');
    expect(guest.state.players[guest.myId].name).toBe('Bob');
    expect(host.state.pendingJoinRequest.id).toBe(attacker.myId);
  });

  it('rejoins a disconnected seat only for the same authenticated player identity', async () => {
    const { host, guest } = await twoPlayerGame();
    const guestId = guest.myId;

    guest.client.channel.simulateDrop();
    host.client._markDisconnected(guestId);
    await flush();

    const returning = makeTrackedClient();
    returning.setAuthUserId(guest.authUserId);
    returning.client.myId = guestId;
    await returning.client.rejoinGame();
    await flush();

    expect(returning.state.players[guestId].connected).toBe(true);
    expect(returning.state.players[guestId].name).toBe('Bob');
  });

  it('creates a separate seat when two tabs share the same Auth identity', async () => {
    const host = makeTrackedClient();
    const code = await host.client.hostGame('Alice', ['horror'], [], false, { horror: 50 }, 25);
    const secondTab = makeTrackedClient();
    secondTab.setAuthUserId(host.authUserId);

    await expect(secondTab.client.joinGame(code, 'Bob in another tab')).resolves.toEqual({ needsChoice: false });
    await flush();

    expect(secondTab.myId).not.toBe(host.myId);
    expect(Object.keys(host.state.players)).toHaveLength(2);
    expect(host.state.players[secondTab.myId].name).toBe('Bob in another tab');
    expect(secondTab.state.serverRevision).toBe(host.state.serverRevision);
    expect(secondTab.state.players).toEqual(host.state.players);
    expect(host.state.players[secondTab.myId].avatar).toBe(secondTab.state.players[secondTab.myId].avatar);

    secondTab.client.changeAvatar('👽');
    await flush();
    expect(host.state.players[secondTab.myId].avatar).toBe('👽');
    expect(secondTab.state.players[secondTab.myId].avatar).toBe('👽');
  });

  it('reconnects the same authenticated seat during the disconnect grace period', async () => {
    vi.useFakeTimers();
    const host = makeTrackedClient();
    const code = await host.client.hostGame('Alice', ['horror'], [], false, { horror: 50 }, 25);
    const guest = makeTrackedClient();
    const joined = guest.client.joinGame(code, 'Bob');
    await vi.advanceTimersByTimeAsync(50);
    await joined;
    host.client.startGame();
    await vi.advanceTimersByTimeAsync(50);

    guest.client.channel.simulateDrop();
    await vi.advanceTimersByTimeAsync(50);
    expect(host.state.players[guest.myId].connected).toBe(true);

    const returning = makeTrackedClient();
    returning.setAuthUserId(guest.authUserId);
    returning.client.myId = guest.myId;
    const joinAttempt = returning.client.rejoinGame();
    await vi.advanceTimersByTimeAsync(50);

    await expect(joinAttempt).resolves.toBeUndefined();
  });

  it('self-heals a seat wrongly reported as disconnected instead of needing a refresh', async () => {
    const { host, guest } = await twoPlayerGame();

    // A stale snapshot from the host claims the guest has dropped, even though
    // the guest is plainly still here and receiving it.
    host.client.state.players[guest.myId].connected = false;
    host.client._send({ t: 'state', state: host.client.state });
    await flush();

    expect(guest.state.players[guest.myId].connected).toBe(true);
    expect(host.state.players[guest.myId].connected).toBe(true);
  });

  it('rejects state publication by a non-host even when the client fabricates a higher revision', async () => {
    const { host, guest } = await twoPlayerGame();

    // A local snapshot claiming the host is gone must not grant guest authority.
    guest.client.state.players[host.myId].connected = false;
    expect(guest.client.isHost()).toBe(false);
    expect(host.client.isHost()).toBe(true);

    await guest.client._send({ t: 'state', state: guest.client.state });
    await flush();

    expect(host.client.isHost()).toBe(true);
    expect(guest.client.isHost()).toBe(false);
    expect(host.state.players[host.myId].connected).toBe(true);
    expect(guest.events.some((event) => event.type === 'relayError')).toBe(true);
  });

  it('claims still resolve for both players after a drop and recovery', async () => {
    const { host, guest } = await twoPlayerGame();

    host.client.channel.simulateDrop();
    await flush();
    host.client._checkConnection();
    await flush();

    const text = host.state.players[host.myId].board[0];
    host.client.claim(0);
    await flush();
    expect(guest.state.pendingClaim).not.toBeNull();

    guest.client.vote(guest.state.pendingClaim.claimId, true);
    await flush();

    expect(host.state.pendingClaim).toBeNull();
    expect(guest.state.pendingClaim).toBeNull();
    expect(host.state.acceptedTropes).toContain(text);
    expect(guest.state.acceptedTropes).toContain(text);
  });
});

describe('GameClient session recovery', () => {
  beforeEach(() => {
    resetFakeSupabase();
    sessionStorage.clear();
    localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('falls back to the localStorage backup when the tab-scoped session is gone', async () => {
    const host = makeTrackedClient();
    await host.client.hostGame('Alice', ['horror'], [], false, { horror: 50 }, 25);

    // Closing and reopening the tab wipes sessionStorage but not localStorage.
    sessionStorage.clear();

    expect(GameClient.getSavedSession()).toMatchObject({ name: 'Alice', myId: host.myId });
  });

  it('restores the server-authoritative room when nobody is left connected', async () => {
    vi.useFakeTimers();
    const host = makeTrackedClient();
    const code = await host.client.hostGame('Alice', ['horror'], [], false, { horror: 50 }, 25);
    host.client.startGame();
    const claimedText = host.state.players[host.myId].board[0];
    host.client.claim(0);
    await vi.advanceTimersByTimeAsync(50);
    expect(host.state.acceptedTropes).toContain(claimedText);

    // The host disconnects, while the server retains the last trusted state.
    host.client.destroy();

    const returning = makeTrackedClient();
    returning.setAuthUserId(host.authUserId);
    const rejoin = returning.client.rejoinGame();
    await expect(rejoin).resolves.toBeUndefined();

    expect(returning.state.code).toBe(code);
    expect(returning.state.started).toBe(true);
    expect(returning.state.acceptedTropes).toContain(claimedText);
    expect(returning.state.players[returning.myId].marked).toContain(0);
    expect(returning.client.isHost()).toBe(true);
    expect(returning.events.some((e) => e.type === 'gameRestored')).toBe(true);
  });

  it('restores a guest from server state without a connected host', async () => {
    const host = makeTrackedClient();
    const code = await host.client.hostGame('Alice', ['horror'], [], false, { horror: 50 }, 25);
    const guest = makeTrackedClient();
    await guest.client.joinGame(code, 'Bob');
    await flush();
    const guestId = guest.myId;
    const board = [...guest.state.players[guestId].board];
    host.client.destroy();
    guest.client.destroy();

    const returning = makeTrackedClient();
    returning.setAuthUserId(guest.authUserId);
    await expect(returning.client.rejoinGame()).resolves.toBeUndefined();

    expect(returning.myId).toBe(guestId);
    expect(returning.state.players[guestId].board).toEqual(board);
    expect(returning.client.isHost()).toBe(false);
  });

  it('retries a transient relay failure while preserving the saved seat', async () => {
    const host = makeTrackedClient();
    await host.client.hostGame('Alice', ['horror'], [], false, { horror: 50 }, 25);
    host.client.destroy();
    const saved = GameClient.getSavedSession();
    const returning = makeTrackedClient();
    returning.setAuthUserId(host.authUserId);
    const invoke = vi.spyOn(returning.client.supabase.functions, 'invoke').mockResolvedValueOnce({
      data: null,
      error: new Error('Network unavailable.'),
    });

    await expect(returning.client.rejoinGame()).resolves.toBeUndefined();
    expect(invoke.mock.calls.filter(([, options]) => options.body.operation === 'join')).toHaveLength(2);
    expect(GameClient.getSavedSession()).toEqual(saved);
    expect(returning.myId).toBe(saved.myId);
  });

  it('retries a failed Realtime subscription once when reconnecting a saved player', async () => {
    const host = makeTrackedClient();
    await host.client.hostGame('Alice', ['horror'], [], false, { horror: 50 }, 25);
    host.client.destroy();

    const returning = makeTrackedClient();
    returning.setAuthUserId(host.authUserId);
    const connectChannel = returning.client._connectChannel.bind(returning.client);
    const failure = new Error('Realtime subscription failed after returning from the background.');
    const connect = vi
      .spyOn(returning.client, '_connectChannel')
      .mockRejectedValueOnce(failure)
      .mockImplementation(connectChannel);

    await expect(returning.client.rejoinGame()).resolves.toBeUndefined();

    expect(connect).toHaveBeenCalledTimes(2);
    expect(returning.client.isHost()).toBe(true);
    returning.client.destroy();
  });

  it.each([404, 410])('clears saved recovery only when the server confirms terminal status %s', async (httpStatus) => {
    const host = makeTrackedClient();
    await host.client.hostGame('Alice', ['horror'], [], false, { horror: 50 }, 25);
    host.client.destroy();
    const returning = makeTrackedClient();
    returning.setAuthUserId(host.authUserId);
    const error = new Error('Non-2xx response.');
    error.context = { status: httpStatus };
    vi.spyOn(returning.client.supabase.functions, 'invoke').mockResolvedValueOnce({ data: null, error });

    await expect(returning.client.rejoinGame()).rejects.toThrow(
      httpStatus === 410 ? /game has ended/i : /no game was found/i,
    );
    expect(GameClient.getSavedSession()).toBeNull();
    returning.client.destroy();
  });

  it('still reports the game as gone when there is no snapshot to revive', async () => {
    vi.useFakeTimers();
    const host = makeTrackedClient();
    await host.client.hostGame('Alice', ['horror'], [], false, { horror: 50 }, 25);
    host.client.destroy();
    resetFakeSupabase();
    localStorage.removeItem('movie-bingo-snapshot');

    const returning = makeTrackedClient();
    // Attach the rejection expectation before advancing timers so it's never
    // momentarily an unhandled rejection.
    const assertion = expect(returning.client.rejoinGame()).rejects.toThrow(/game not found/i);
    await vi.advanceTimersByTimeAsync(11000);
    await assertion;
    expect(GameClient.getSavedSession()).not.toBeNull();
  });

  it('lets a stale returning client be corrected by the live game instead of rolling it back', async () => {
    const host = makeTrackedClient();
    const code = await host.client.hostGame('Alice', ['horror'], [], false, { horror: 50 }, 25);
    const guest = makeTrackedClient();
    await guest.client.joinGame(code, 'Bob');
    await flush();
    host.client.startGame();
    await flush();

    // A snapshot taken before the game started, replayed by a client that
    // thinks it is still pre-game.
    const stale = structuredClone(guest.client.state);
    stale.gameOver = true;
    stale.rev = Number.MAX_SAFE_INTEGER;

    await guest.client._send({ t: 'state', state: stale });
    await flush();

    expect(host.state.started).toBe(true);
    expect(host.state.gameOver).toBe(false);
    expect(guest.state.started).toBe(true);
    expect(guest.events.some((event) => event.type === 'relayError')).toBe(true);
  });

  it('rejects host-only actions forged by a guest using the host player id', async () => {
    const host = makeTrackedClient();
    const code = await host.client.hostGame('Alice', ['horror'], [], false, { horror: 50 }, 25);
    const guest = makeTrackedClient();
    await guest.client.joinGame(code, 'Bob');
    await flush();
    const originalGenres = [...host.state.genres];

    await guest.client._send({
      t: 'action',
      from: host.myId,
      action: { t: 'reset', genres: ['comedy'], subgenreSelections: [], freeSpace: false },
    });
    await flush();

    expect(host.state.genres).toEqual(originalGenres);
    expect(guest.events.some((event) => event.type === 'relayError')).toBe(true);
  });

  it('drops a snapshot that belongs to a different game code', async () => {
    const host = makeTrackedClient();
    await host.client.hostGame('Alice', ['horror'], [], false, { horror: 50 }, 25);
    expect(GameClient.getSavedSnapshot('ZZZZ')).toBeNull();
  });

  it('forgets the snapshot when a player deliberately leaves', async () => {
    const host = makeTrackedClient();
    await host.client.hostGame('Alice', ['horror'], [], false, { horror: 50 }, 25);
    host.client.leaveGame();
    expect(GameClient.getSavedSnapshot()).toBeNull();
    expect(GameClient.getSavedSession()).toBeNull();
  });
});
