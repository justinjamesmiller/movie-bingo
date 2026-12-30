import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import HostAccountPanel from './HostAccountPanel.jsx';

const game = { code: 'ABCD', name: 'Host', movie: 'Film night', started: true, gameOver: false };
function account(overrides = {}) {
  return {
    user: { id: 'host', email: 'host@example.com' },
    loading: false,
    error: '',
    listGames: vi.fn().mockResolvedValue({ games: [], nextCursor: null }),
    requestLink: vi.fn(),
    signOut: vi.fn(),
    ...overrides,
  };
}

describe('HostAccountPanel', () => {
  it('sends sign-up/sign-in links and visibly reports delivery failures', async () => {
    const auth = account({ user: null });
    render(<HostAccountPanel account={auth} onResume={vi.fn()} />);
    fireEvent.change(screen.getByLabelText('Host account email'), { target: { value: 'host@example.com' } });
    fireEvent.click(screen.getByRole('button', { name: 'Email me a sign-in link' }));
    expect(await screen.findByRole('status')).toHaveTextContent('Check your inbox');
    expect(screen.getByRole('status')).toHaveTextContent(
      /same browser and profile.*Another browser or device may require verification again before hosting/,
    );
    expect(auth.requestLink).toHaveBeenCalledWith('host@example.com');
    auth.requestLink.mockRejectedValue(new Error('Email delivery failed'));
    fireEvent.click(screen.getByRole('button', { name: 'Email me a sign-in link' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Email delivery failed');
  });

  it('loads owned games, supports pagination and resume, and reports refresh or sign-out errors', async () => {
    const auth = account();
    auth.listGames
      .mockResolvedValueOnce({ games: [game], nextCursor: 'ABCD' })
      .mockResolvedValueOnce({ games: [{ ...game, code: 'BCDE', gameOver: true }], nextCursor: null });
    const onResume = vi.fn();
    render(<HostAccountPanel account={auth} onResume={onResume} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Resume ABCD' }));
    expect(onResume).toHaveBeenCalledWith('ABCD');
    fireEvent.click(screen.getByRole('button', { name: 'More games' }));
    await screen.findByRole('button', { name: 'Resume BCDE' });
    expect(auth.listGames).toHaveBeenLastCalledWith('ABCD');
    expect(screen.getByText('Finished watch')).toBeInTheDocument();
    auth.listGames.mockRejectedValue(new Error('Game list unavailable'));
    fireEvent.click(screen.getByRole('button', { name: 'Refresh games' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Game list unavailable');
    auth.signOut.mockRejectedValue(new Error('Sign-out failed'));
    fireEvent.click(screen.getByRole('button', { name: 'Sign out' }));
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Sign-out failed'));
  });
});
