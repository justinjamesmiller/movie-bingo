import { describe, expect, it } from 'vitest';
import { GameCatchUpTracker, mergeCatchUp } from './gameCatchUp.js';

function state(overrides = {}) {
  return {
    code: 'ABCD',
    rev: 1,
    players: { p1: { board: ['A', 'B'], marked: [] } },
    claimHistory: [],
    activityLog: [],
    ...overrides,
  };
}

function vote(id, voterIds = ['p2'], overrides = {}) {
  return { id, text: 'A', kind: 'mark', approved: true, voterIds, participantIds: ['p1', 'p2'], ...overrides };
}

describe('GameCatchUpTracker', () => {
  it('does not replay history on initial join or repeated snapshots', () => {
    const tracker = new GameCatchUpTracker();
    const initial = state({ claimHistory: [vote('old')] });
    expect(tracker.update(initial, 'p1')).toBeNull();
    expect(tracker.update(initial, 'p1')).toBeNull();
  });

  it('reports a completed vote missed while connected, including a rejected vote', () => {
    const tracker = new GameCatchUpTracker();
    tracker.update(state(), 'p1');
    const next = state({ claimHistory: [vote('missed', ['p2'], { approved: false })] });
    expect(tracker.update(next, 'p1')).toMatchObject({
      reconnected: false,
      votes: [{ id: 'missed', approved: false, missed: true }],
    });
    expect(tracker.update(next, 'p1')).toBeNull();
  });

  it('does not call a negative vote, a late join, or legacy unknown participation a missed vote', () => {
    const tracker = new GameCatchUpTracker();
    tracker.update(state(), 'p1');
    expect(
      tracker.update(
        state({
          claimHistory: [
            vote('voted', ['p1'], { approved: false }),
            vote('ineligible', ['p2'], { participantIds: ['p2'] }),
            vote('legacy', undefined, { voterIds: undefined }),
          ],
        }),
        'p1',
      ),
    ).toBeNull();
  });

  it('summarizes activity and automatic board updates after reconnect, not during the outage', () => {
    const tracker = new GameCatchUpTracker();
    const initial = state();
    tracker.update(initial, 'p1');
    tracker.setConnected(false);
    const next = state({
      rev: 2,
      claimHistory: [vote('away')],
      activityLog: [{ id: 'new', text: '"A" accepted' }],
      players: { p1: { board: ['A', 'B'], marked: [0] } },
    });
    expect(tracker.update(next, 'p1')).toBeNull();
    expect(tracker.setConnected(true)).toMatchObject({
      reconnected: true,
      addedMarks: ['A'],
      votes: [{ missed: true }],
      activity: [{ id: 'new' }],
    });
    expect(tracker.update(next, 'p1')).toBeNull();
  });

  it('handles reconnect before the fresh snapshot and remains quiet if nothing happened', () => {
    const tracker = new GameCatchUpTracker();
    tracker.update(state(), 'p1');
    tracker.setConnected(false);
    expect(tracker.setConnected(true)).toBeNull();
    expect(tracker.update(state(), 'p1')).toBeNull();
    tracker.setConnected(false);
    tracker.setConnected(true);
    expect(
      tracker.update(state({ activityLog: [{ id: 'start', text: 'The host started the game.' }] }), 'p1'),
    ).toMatchObject({ reconnected: true, activity: [{ id: 'start' }] });
  });

  it('waits for fresh activity if reconnect first receives an unchanged cached snapshot', () => {
    const tracker = new GameCatchUpTracker();
    tracker.update(state(), 'p1');
    tracker.setConnected(false);
    tracker.update(state(), 'p1');
    expect(tracker.setConnected(true)).toBeNull();
    expect(
      tracker.update(state({ rev: 2, activityLog: [{ id: 'fresh', text: 'The host started the game.' }] }), 'p1'),
    ).toMatchObject({ reconnected: true, activity: [{ id: 'fresh' }] });
  });

  it('uses the saved snapshot for refresh/rejoin and reports a re-dealt board', () => {
    const tracker = new GameCatchUpTracker(state(), 'p1');
    expect(
      tracker.update(
        state({
          players: { p1: { board: ['B', 'A'], marked: [0] } },
        }),
        'p1',
      ),
    ).toMatchObject({ reconnected: true, boardChanged: true, addedMarks: [] });
  });

  it('resets tracking for a different player/game and explicit game reset', () => {
    const tracker = new GameCatchUpTracker(state(), 'p1');
    expect(tracker.update(state({ code: 'EFGH', claimHistory: [vote('other-game')] }), 'p1')).toBeNull();
    tracker.reset();
    expect(tracker.update(state({ claimHistory: [vote('new-watch')] }), 'p1')).toBeNull();
  });

  it('reconciles unread board updates when a mark is subsequently removed', () => {
    const tracker = new GameCatchUpTracker();
    tracker.update(state(), 'p1');
    const marked = tracker.update(
      state({
        claimHistory: [vote('marked')],
        players: { p1: { board: ['A', 'B'], marked: [0] } },
      }),
      'p1',
    );
    const unmarked = tracker.update(
      state({
        claimHistory: [vote('marked'), vote('unmarked', ['p2'], { kind: 'unmark' })],
      }),
      'p1',
    );
    expect(mergeCatchUp(marked, unmarked)).toMatchObject({
      addedMarks: [],
      removedMarks: ['A'],
      votes: [{ id: 'marked' }, { id: 'unmarked' }],
    });
  });

  it('merges unread summaries without duplicate votes and warns when retained history is incomplete', () => {
    const tracker = new GameCatchUpTracker(state({ claimHistory: [vote('old')] }), 'p1');
    const summary = tracker.update(
      state({
        claimHistory: Array.from({ length: 100 }, (_, i) => vote(`new-${i}`)),
      }),
      'p1',
    );
    expect(summary.historyLimited).toBe(true);
    expect(mergeCatchUp(summary, summary).votes).toHaveLength(100);
    expect(mergeCatchUp(summary, null)).toBe(summary);
  });
});
