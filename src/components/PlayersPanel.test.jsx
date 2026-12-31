import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import PlayersPanel from './PlayersPanel.jsx';

const players = [
  { id: 'p1', name: 'Alice', avatar: '🎬', connected: true, ready: true, wagered: [0, 1, 2, 3, 4], marked: [0, 2] },
  { id: 'p2', name: 'Bob', avatar: '🍿', connected: false, wagered: [1], marked: [] },
];

function renderPanel(overrides = {}) {
  return render(
    <PlayersPanel
      players={players}
      hostIds={['p1']}
      myId="p1"
      isHost
      wagerCount={3}
      maxWagers={5}
      started={false}
      bingoCounts={{ p1: 1, p2: 0 }}
      onKick={vi.fn()}
      {...overrides}
    />,
  );
}

describe('PlayersPanel', () => {
  it('shows player status, readiness, bingo counts, and pre-game wager hint', () => {
    renderPanel();

    expect(screen.getByText(/Alice/)).toBeInTheDocument();
    expect(screen.getByText('HOST')).toBeInTheDocument();
    expect(screen.getByText('READY')).toBeInTheDocument();
    expect(screen.getByText('2 marked · 1 bingo · 2/5 wagered marked')).toBeInTheDocument();
    expect(screen.getByText(/Bob \(disconnected\)/)).toBeInTheDocument();
    expect(screen.getByText('0 marked · 0 bingos · 0/1 wagered marked')).toBeInTheDocument();
    expect(screen.getByText('Wagered: 3 / 5')).toBeInTheDocument();
  });

  it.each([true, false])('offers team selection only to hosts (host: %s)', (isHost) => {
    renderPanel({
      isHost,
      myId: isHost ? 'p1' : 'p2',
      players: players.map((player, team) => ({ ...player, team })),
      teams: { mode: 'shared', assignment: 'random', count: 2 },
    });
    expect(screen.queryAllByRole('combobox', { name: /^Team for/ })).toHaveLength(isHost ? 2 : 0);
  });

  it.each(['shared', 'combined'])('shows board totals once per team only for shared boards (%s)', (mode) => {
    const teammates = players.map((player) => ({ ...player, team: 0, marked: [1, 2], wagered: [1] }));
    renderPanel({
      players: teammates,
      teams: { mode, assignment: 'random', count: 2 },
      teamStandings: [{ team: 0, name: 'Red Team', emoji: '🔴', members: teammates, bingos: 0 }],
    });
    const standings = screen.getByRole('list', { name: 'Team standings' });
    expect(standings.textContent.includes('2 marked · 0 bingos · 1/1 wagered marked')).toBe(mode === 'shared');
    expect(screen.getAllByText(/2 marked/)).toHaveLength(mode === 'shared' ? 1 : 2);
  });

  it.each([true, false])('lets hosts rename any team and players only their own (host: %s)', (isHost) => {
    const onRenameTeam = vi.fn();
    const teammates = players.map((player, team) => ({ ...player, team }));
    renderPanel({
      isHost,
      players: teammates,
      teams: { mode: 'shared', assignment: 'random', count: 2 },
      teamStandings: [
        { team: 0, name: 'Red Team', emoji: '🔴', members: [teammates[0]], bingos: 0 },
        { team: 1, name: 'Critics', emoji: '🔵', members: [teammates[1]], bingos: 0 },
      ],
      onRenameTeam,
    });
    expect(screen.queryByRole('button', { name: 'Rename Critics' }) !== null).toBe(isHost);
    fireEvent.click(screen.getByRole('button', { name: 'Rename Red Team' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'New name for Red Team' }), {
      target: { value: 'Popcorn Pals' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(onRenameTeam).toHaveBeenCalledWith(0, 'Popcorn Pals');
  });

  it('lets the host request removing another player', () => {
    const onKick = vi.fn();
    renderPanel({ onKick });

    fireEvent.click(screen.getByRole('button', { name: 'Remove' }));
    expect(onKick).toHaveBeenCalledWith('p2', 'Bob');
  });

  it('uses explicit readiness independently of wagers and lets players change it', () => {
    const onSetReady = vi.fn();
    renderPanel({ players: [{ ...players[0], ready: false }, players[1]], onSetReady });
    expect(screen.getByText('0 / 2 players ready')).toBeInTheDocument();
    expect(screen.queryByText('READY')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: "I'm ready" }));
    expect(onSetReady).toHaveBeenCalledWith(true);
  });

  it('does not count disconnected players as ready or offer readiness during play', () => {
    const view = renderPanel({ players: [{ ...players[0], connected: false }, players[1]] });
    expect(screen.getByText('0 / 2 players ready')).toBeInTheDocument();
    view.rerender(<PlayersPanel players={players} myId="p1" started bingoCounts={{}} />);
    expect(screen.queryByRole('button', { name: 'Not ready' })).toBeNull();
    expect(screen.queryByText('READY')).toBeNull();
  });

  it('offers Start Game below readiness to hosts only, without a ready check for a lone host', () => {
    const onStartGame = vi.fn();
    const view = renderPanel({ isHost: true, onStartGame });
    const ready = screen.getByRole('button', { name: 'Not ready' });
    const start = screen.getByRole('button', { name: 'Start Game' });
    expect(ready.compareDocumentPosition(start)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    fireEvent.click(start);
    expect(onStartGame).toHaveBeenCalledTimes(1);

    view.rerender(<PlayersPanel players={[players[0]]} myId="p1" isHost bingoCounts={{}} />);
    expect(screen.queryByRole('button', { name: 'Not ready' })).toBeNull();
    expect(screen.queryByText(/players ready/)).toBeNull();
    expect(screen.getByRole('button', { name: 'Start Game' })).toBeInTheDocument();

    view.rerender(<PlayersPanel players={players} myId="p2" bingoCounts={{}} />);
    expect(screen.queryByRole('button', { name: 'Start Game' })).toBeNull();
  });

  it('shows wager guidance by default before play', () => {
    renderPanel();

    expect(screen.getByText(/tropes you think are extra likely/)).toBeInTheDocument();
    expect(screen.getByText(/Wagered:/)).toBeInTheDocument();
  });

  it('hides wager-hit stats only for players without wagers', () => {
    renderPanel({ players: [{ ...players[0], wagered: [] }, players[1]] });

    expect(screen.getByText('2 marked · 1 bingo')).toBeInTheDocument();
    expect(screen.queryByText(/2 marked · 1 bingo ·/)).toBeNull();
    expect(screen.getByText('0 marked · 0 bingos · 0/1 wagered marked')).toBeInTheDocument();
  });

  it('shows call metrics only after a player makes a call', () => {
    const onCallScoreClick = vi.fn();
    renderPanel({ callStats: { p1: { made: 2, correct: 1 }, p2: { made: 0, correct: 0 } }, onCallScoreClick });

    expect(screen.getByRole('button', { name: '📣 1/2 calls' }).closest('.player-stats')).toHaveTextContent('2 marked');
    expect(screen.getByText('0 marked · 0 bingos · 0/1 wagered marked')).not.toHaveTextContent('calls');
    fireEvent.click(screen.getByRole('button', { name: '📣 1/2 calls' }));
    expect(onCallScoreClick).toHaveBeenCalledWith(players[0]);
    expect(screen.queryByRole('button', { name: '📣 0/0 calls' })).toBeNull();
  });

  it('opens player options when the current player clicks their name or avatar', () => {
    const onEditSelf = vi.fn();
    renderPanel({ onEditSelf });

    fireEvent.click(screen.getByRole('button', { name: 'Your player options' }));
    expect(onEditSelf).toHaveBeenCalledTimes(1);
  });

  it('shows multiple badges alongside a current superlative and opens the selected award', () => {
    const onAwardClick = vi.fn();
    const patternHunter = { id: 'pattern-hunter', kind: 'badge', name: 'Pattern Hunter' };
    const almostBingos = { id: 'most-almost-bingos', kind: 'superlative', name: 'Most Almost-Bingos' };
    renderPanel({
      onAwardClick,
      awards: { p1: { superlatives: [almostBingos], badges: [patternHunter] } },
      latestAwards: { p1: { superlative: almostBingos, badge: patternHunter } },
    });

    expect(screen.getByRole('button', { name: 'Superlative: Most Almost-Bingos' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Badge: Pattern Hunter' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Badge: Wager Architect' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Badge: Pattern Hunter' }));
    expect(onAwardClick).toHaveBeenCalledWith(players[0], patternHunter);
  });

  it('hides host-only remove controls and pre-game copy when appropriate', () => {
    renderPanel({ isHost: false, started: true });

    expect(screen.queryByRole('button', { name: 'Remove' })).toBeNull();
    expect(screen.queryByText(/tropes you think are extra likely/)).toBeNull();
  });
});
