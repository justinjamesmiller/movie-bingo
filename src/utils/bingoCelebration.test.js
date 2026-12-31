import { describe, expect, it } from 'vitest';
import { findNewBingo, getBingoBaseline } from './bingoCelebration.js';

function state(marked, teams = { p1: 0, p2: 0 }) {
  return {
    code: 'ABCD',
    winPatterns: ['lines'],
    teams: { mode: 'shared', assignment: 'random', count: 2 },
    seatOrder: Object.keys(teams),
    players: Object.fromEntries(Object.entries(teams).map(([id, team]) => [id, { marked, team }])),
  };
}

function find(before, after, myId = 'p2') {
  return findNewBingo(getBingoBaseline(before), getBingoBaseline(after), after, myId);
}

describe('findNewBingo', () => {
  it('reports each teammate their own completion', () => {
    for (const id of ['p1', 'p2']) expect(find(state([0, 1, 2, 3]), state([0, 1, 2, 3, 4]), id).playerId).toBe(id);
  });

  it('still celebrates when another player joins or moves in the same update', () => {
    const joined = state([0, 1, 2, 3, 4], { p1: 0, p2: 0, p3: 1 });
    expect(find(state([0, 1, 2, 3]), joined)).toMatchObject({ playerId: 'p2', count: 1 });
    const moved = state([0, 1, 2, 3, 4], { p1: 1, p2: 0 });
    expect(find(state([0, 1, 2, 3]), moved)).toMatchObject({ playerId: 'p2' });
  });

  it('ignores a board gained by switching teams or starting a new watch', () => {
    const before = state([0, 1, 2, 3], { p1: 0, p2: 1 });
    expect(find(before, state([0, 1, 2, 3, 4], { p1: 1, p2: 0 }))).toBeNull();
    const nextWatch = { ...state([0, 1, 2, 3, 4]), marathon: { watches: [{}] } };
    expect(find(state([0, 1, 2, 3]), nextWatch)).toBeNull();
  });
});
