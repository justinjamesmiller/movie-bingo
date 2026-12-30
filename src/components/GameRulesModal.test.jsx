import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import GameRulesModal from './GameRulesModal.jsx';

describe('GameRulesModal', () => {
  it('warns about fresh boards only when the shared teams change', () => {
    const teams = { mode: 'shared', assignment: 'random', count: 2 };
    render(<GameRulesModal started teams={teams} onConfirm={vi.fn()} onCancel={vi.fn()} />);

    fireEvent.click(screen.getByRole('checkbox', { name: /corners/i }));
    expect(screen.queryByText(/deals fresh team boards/)).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Number of teams'), { target: { value: '3' } });
    expect(screen.getByText(/deals fresh team boards/)).toHaveTextContent(/wagers are cleared/);
  });

  it('proposes changed rules mid-game and keeps at least one win pattern', () => {
    const onConfirm = vi.fn();
    render(<GameRulesModal started onConfirm={onConfirm} onCancel={vi.fn()} />);
    const propose = screen.getByRole('button', { name: 'Propose to players' });
    expect(propose).toBeDisabled();
    expect(screen.getByRole('checkbox', { name: /line/i })).toBeDisabled();

    fireEvent.click(screen.getByRole('checkbox', { name: /corners/i }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Play in teams' }));
    fireEvent.change(screen.getByLabelText('Scoring'), { target: { value: 'combined' } });
    expect(screen.getByText(/Players keep their own boards and wagers/)).toHaveTextContent(
      /sum of its players' bingos/,
    );
    fireEvent.change(screen.getByLabelText('Number of teams'), { target: { value: '3' } });
    fireEvent.change(screen.getByLabelText('Team assignment'), { target: { value: 'host' } });
    fireEvent.click(propose);

    expect(onConfirm).toHaveBeenCalledWith({
      winPatterns: ['lines', 'corners'],
      teams: { mode: 'combined', assignment: 'host', count: 3 },
    });
  });
});
