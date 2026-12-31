import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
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
    verifyCode: vi.fn(),
    signOut: vi.fn(),
    ...overrides,
  };
}

describe('HostAccountPanel', () => {
  it('sends sign-up/sign-in links and visibly reports delivery failures', async () => {
    const auth = account({ user: null });
    render(<HostAccountPanel account={auth} onResume={vi.fn()} />);
    fireEvent.change(screen.getByLabelText('Host account email'), { target: { value: 'host@example.com' } });
    fireEvent.click(screen.getByRole('button', { name: 'Email me a sign-in link or code' }));
    expect(await screen.findByRole('status')).toHaveTextContent('Check your inbox');
    expect(screen.getByRole('status')).toHaveTextContent(
      /Click the link or enter its six-digit code.*installed Home Screen app.*enter the code to sign in inside the app/,
    );
    expect(auth.requestLink).toHaveBeenCalledWith('host@example.com');
    auth.requestLink.mockRejectedValue(new Error('Email delivery failed'));
    fireEvent.click(screen.getByRole('button', { name: 'Email me a sign-in link or code' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Email delivery failed');
  });

  it('accepts a copied code after reopening without requesting another email and keeps failed codes for retry', async () => {
    const auth = account({ user: null });
    auth.verifyCode.mockRejectedValueOnce(new Error('Invalid or expired code')).mockImplementationOnce(async () => {
      auth.user = { id: 'host', email: 'host@example.com' };
    });
    render(<HostAccountPanel account={auth} onResume={vi.fn()} />);
    fireEvent.change(screen.getByLabelText('Host account email'), { target: { value: 'host@example.com' } });
    const code = screen.getByLabelText('Email sign-in code');
    const signIn = screen.getByRole('button', { name: 'Sign in with code' });
    expect(signIn).toBeDisabled();
    fireEvent.change(code, { target: { value: '123 456' } });
    expect(code).toHaveValue('123456');
    fireEvent.click(signIn);
    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid or expired code');
    expect(code).toHaveValue('123456');
    expect(auth.requestLink).not.toHaveBeenCalled();
    fireEvent.click(signIn);
    await screen.findByText('Signed in as host@example.com');
    expect(auth.verifyCode).toHaveBeenCalledTimes(2);
    expect(auth.verifyCode).toHaveBeenLastCalledWith('host@example.com', '123456');
  });

  it('blocks duplicate verification and email requests while a code is being checked', async () => {
    let finish;
    const auth = account({
      user: null,
      verifyCode: vi.fn(
        () =>
          new Promise((resolve) => {
            finish = resolve;
          }),
      ),
    });
    render(<HostAccountPanel account={auth} onResume={vi.fn()} />);
    const email = screen.getByLabelText('Host account email');
    const code = screen.getByLabelText('Email sign-in code');
    fireEvent.change(email, { target: { value: 'host@example.com' } });
    fireEvent.change(code, { target: { value: '123456' } });
    fireEvent.submit(code.closest('form'));
    fireEvent.submit(code.closest('form'));
    expect(auth.verifyCode).toHaveBeenCalledOnce();
    expect(email).toBeDisabled();
    expect(code).toBeDisabled();
    fireEvent.submit(email.closest('form'));
    expect(auth.requestLink).not.toHaveBeenCalled();
    await act(async () => finish());
  });

  it('validates the shared email before verifying a code and clears a previous code only after a new email is sent', async () => {
    const auth = account({ user: null });
    render(<HostAccountPanel account={auth} onResume={vi.fn()} />);
    const email = screen.getByLabelText('Host account email');
    const code = screen.getByLabelText('Email sign-in code');
    fireEvent.change(email, { target: { value: 'not-an-email' } });
    fireEvent.change(code, { target: { value: '123456' } });
    fireEvent.submit(code.closest('form'));
    expect(auth.verifyCode).not.toHaveBeenCalled();
    fireEvent.change(email, { target: { value: 'host@example.com' } });
    fireEvent.change(code, { target: { value: '123456' } });
    auth.requestLink.mockRejectedValueOnce(new Error('Please wait before requesting another email'));
    fireEvent.click(screen.getByRole('button', { name: 'Email me a sign-in link or code' }));
    await screen.findByRole('alert');
    expect(code).toHaveValue('123456');
    fireEvent.click(screen.getByRole('button', { name: 'Email me a sign-in link or code' }));
    await screen.findByRole('status');
    expect(code).toHaveValue('');
  });

  it('deletes an owned game only after confirmation and keeps it listed when deletion fails', async () => {
    const auth = account({
      deleteGame: vi.fn().mockRejectedValueOnce(new Error('Could not delete the game.')).mockResolvedValue(),
    });
    auth.listGames.mockResolvedValue({ games: [game], nextCursor: null });
    const onDeleted = vi.fn();
    render(<HostAccountPanel account={auth} onResume={vi.fn()} onDeleted={onDeleted} />);
    const remove = await screen.findByRole('button', { name: 'Delete ABCD' });
    fireEvent.click(remove);
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(auth.deleteGame).not.toHaveBeenCalled();
    fireEvent.click(remove);
    fireEvent.click(screen.getByRole('button', { name: '🗑️ Delete Game' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not delete the game.');
    expect(onDeleted).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Delete ABCD' }));
    fireEvent.click(screen.getByRole('button', { name: '🗑️ Delete Game' }));
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Delete ABCD' })).not.toBeInTheDocument());
    expect(auth.deleteGame).toHaveBeenLastCalledWith('ABCD');
    expect(onDeleted).toHaveBeenCalledWith('ABCD');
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
