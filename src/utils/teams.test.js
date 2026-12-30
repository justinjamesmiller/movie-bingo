import { describe, expect, it } from 'vitest';
import { applyTeams, getTeamStandings, joinTeam } from './teams.js';

function makeContext() {
  let deal = 0;
  return {
    buildPlayerBoard: () => {
      deal += 1;
      return Array.from({ length: 25 }, (_, index) => `deal${deal}-${index}`);
    },
    markAlreadyAcceptedTropes: (board, marked, accepted) => {
      board.forEach((text, index) => accepted.includes(text) && marked.push(index));
    },
    centerIndex: 12,
    shuffle: (items) => [...items],
  };
}

function makeState(ids = ['a', 'b', 'c']) {
  return {
    started: false,
    freeSpace: false,
    tropePool: [],
    acceptedTropes: [],
    seatOrder: ids,
    players: Object.fromEntries(
      ids.map((id) => [id, { id, board: [id], marked: [], wagered: [], ready: true, connected: true }]),
    ),
  };
}

describe('teams', () => {
  it('deals one balanced shared board per team and clears teams when disabled', () => {
    const state = makeState();
    const context = makeContext();
    applyTeams(state, { mode: 'shared', assignment: 'random', count: 2 }, context);
    expect(state.players.a.team).toBe(0);
    expect(state.players.c.team).toBe(0);
    expect(state.players.c.board).toEqual(state.players.a.board);
    expect(state.players.b.board).not.toEqual(state.players.a.board);

    applyTeams(state, null, context);
    expect(state.players.a.team).toBeUndefined();
  });

  it('keeps own boards when scores are combined', () => {
    const state = makeState();
    applyTeams(state, { mode: 'combined', assignment: 'host', count: 2 }, makeContext());
    expect(state.players.a.board).toEqual(['a']);
  });

  it('gives a player who switches teams the new team board', () => {
    const state = makeState();
    const context = makeContext();
    applyTeams(state, { mode: 'shared', assignment: 'random', count: 2 }, context);
    joinTeam(state, 'c', 1, context);
    expect(state.players.c.board).toEqual(state.players.b.board);
    expect(state.players.c.ready).toBe(false);
  });

  it('scores shared teams once and combined teams by total', () => {
    const players = [
      { id: 'a', team: 0 },
      { id: 'b', team: 0 },
    ];
    const counts = { a: 2, b: 2 };
    expect(getTeamStandings(players, { mode: 'shared', count: 2 }, counts)).toMatchObject([{ bingos: 2 }]);
    expect(getTeamStandings(players, { mode: 'combined', count: 2 }, counts)).toMatchObject([{ bingos: 4 }]);
  });
});
