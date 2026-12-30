import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import PlayerBoardModal from './PlayerBoardModal.jsx';

const players = [
  {
    id: 'p1',
    name: 'Alice',
    avatar: '🎬',
    connected: true,
    board: Array.from({ length: 25 }, (_, i) => `Alice trope ${i}`),
    marked: [0, 1, 2, 3, 4],
    wagered: [0],
  },
  {
    id: 'p2',
    name: 'Bob',
    avatar: '🍿',
    connected: false,
    board: Array.from({ length: 25 }, (_, i) => `Bob trope ${i}`),
    marked: [],
    wagered: [1],
  },
  {
    id: 'p3',
    name: 'Carol',
    connected: true,
    board: Array.from({ length: 25 }, (_, i) => `Carol trope ${i}`),
    marked: [],
    wagered: [],
  },
];

function show(overrides = {}) {
  return render(<PlayerBoardModal players={players} initialPlayerId="p1" onClose={vi.fn()} {...overrides} />);
}

describe('PlayerBoardModal', () => {
  it('shows marks, wagers, calls, successful callers, and bingo lines without gameplay controls', () => {
    show({
      calls: { p1: 'Alice trope 5' },
      callStats: { p1: { made: 2, correct: 1 } },
      callersByText: { 'Alice trope 5': [players[0]] },
      successfulCallersByText: { 'Alice trope 0': [players[0]] },
    });
    const modal = screen.getByRole('dialog', { name: 'Player boards' });
    expect(within(modal).getByRole('heading', { name: "🎬 Alice's board" })).toBeInTheDocument();
    expect(
      within(modal).getByRole('group', { name: 'Board space: Alice trope 0, accepted, wagered, successful call' }),
    ).toHaveClass('marked', 'wagered', 'call-hit', 'bingo-line');
    expect(within(modal).getByRole('group', { name: 'Board space: Alice trope 5, called' })).toHaveClass('called');
    expect(within(modal).getByLabelText('Called correctly by Alice')).toBeInTheDocument();
    expect(within(modal).getByText(/5 marked · 1 bingo · 1\/1 wager hits · 1\/2 correct calls/)).toBeInTheDocument();
    expect(within(modal).queryByRole('button', { name: /Board space/ })).toBeNull();
    fireEvent.click(within(modal).getByText('Alice trope 0'));
    expect(within(modal).queryByRole('button', { name: /Submit|Wager this trope/ })).toBeNull();
  });

  it('switches players with the selector and wraps previous/next navigation', () => {
    show();
    fireEvent.click(screen.getByRole('button', { name: 'Previous player board' }));
    expect(screen.getByRole('heading', { name: /Carol's board/ })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Next player board' }));
    expect(screen.getByRole('heading', { name: "🎬 Alice's board" })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Player'), { target: { value: 'p2' } });
    expect(screen.getByRole('heading', { name: "🍿 Bob's board" })).toBeInTheDocument();
    expect(screen.getByText(/This player is disconnected/)).toBeInTheDocument();
    expect(screen.queryByText('Alice trope 0')).toBeNull();
  });

  it('updates the viewed board live and handles the selected player leaving', () => {
    const props = { players, initialPlayerId: 'p2', onClose: vi.fn() };
    const view = render(<PlayerBoardModal {...props} />);
    view.rerender(
      <PlayerBoardModal
        {...props}
        players={players.map((player) => (player.id === 'p2' ? { ...player, marked: [0] } : player))}
      />,
    );
    expect(screen.getByRole('group', { name: 'Board space: Bob trope 0, accepted' })).toHaveClass('marked');
    view.rerender(<PlayerBoardModal {...props} players={players.filter((player) => player.id !== 'p2')} />);
    expect(screen.getByText(/That player left the game/)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: "🎬 Alice's board" })).toBeInTheDocument();
    expect(screen.getByLabelText('Player')).toHaveValue('p1');
  });

  it('disables navigation for a solo player and closes without modifying a board', () => {
    const onClose = vi.fn();
    show({ players: [players[0]], onClose });
    expect(screen.getByRole('button', { name: 'Previous player board' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Next player board' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
