import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import GameCatchUp from './GameCatchUp.jsx';

const summary = {
  reconnected: true,
  boardChanged: false,
  addedMarks: ['Jump scare'],
  removedMarks: [],
  votes: [{ id: 'v1', kind: 'mark', text: 'Car chase', approved: true }],
  activity: [
    { id: 'a1', text: 'First event' },
    { id: 'a2', text: 'Second event' },
    { id: 'a3', text: 'Third event' },
  ],
};

describe('GameCatchUp', () => {
  it('previews three updates until View more, and starts collapsed again after dismissal', () => {
    const onDismiss = vi.fn();
    const view = render(<GameCatchUp summary={summary} onDismiss={onDismiss} />);
    expect(screen.getByText('New marks on your board: Jump scare.')).toBeInTheDocument();
    expect(screen.getByText('"Car chase": approved.')).toBeInTheDocument();
    expect(screen.getByText('First event')).toBeInTheDocument();
    expect(screen.queryByText('Second event')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'View more (2)' }));
    expect(screen.getByText('Third event')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /View more/ })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss catch-up' }));
    expect(onDismiss).toHaveBeenCalled();
    view.rerender(<GameCatchUp summary={null} onDismiss={onDismiss} />);
    view.rerender(<GameCatchUp summary={summary} onDismiss={onDismiss} />);
    expect(screen.queryByText('Second event')).toBeNull();
  });
});
