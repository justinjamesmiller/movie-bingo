import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import HelpModal from './HelpModal.jsx';

describe('HelpModal', () => {
  it('shows current gameplay guidance and closes', () => {
    const onClose = vi.fn();
    render(<HelpModal onClose={onClose} />);

    expect(screen.getByRole('heading', { name: '❓ How to Play' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: '⚙️ Advanced Options', hidden: true })).toBeInTheDocument();
    expect(screen.getByText(/Add Host/i)).toBeInTheDocument();
    expect(screen.getByText(/During play, open/)).toBeInTheDocument();
    expect(screen.getByText(/free center space, optional custom genre\/sub-genre ratios/i)).toBeInTheDocument();
    expect(screen.getByText(/Holiday sub-genres for Christmas, Halloween/i)).toBeInTheDocument();
    expect(screen.getByText(/recovery password of 2 to 128 characters/i)).toBeInTheDocument();
    expect(screen.getByText(/wait up to about a minute and try again/i)).toBeInTheDocument();
    expect(screen.getByText(/only the matching authenticated identity can reclaim a seat/i)).toBeInTheDocument();
    expect(
      screen.getByText(/join as a new player, which still needs host approval after play starts/i),
    ).toBeInTheDocument();
    expect(screen.getByText(/home-page option appears only while the server confirms/i)).toBeInTheDocument();
    expect(screen.getByText(/enter Manual title and choose Use manual title/i)).toBeInTheDocument();
    expect(screen.getByText(/The reveal button disappears after selection/i)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Accessibility', hidden: true })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: '👎 Vote Reasons', hidden: true })).toBeInTheDocument();
    expect(
      screen.getByText(/Use the speaker button.*mute or unmute sound.*Haptic feedback is currently disabled/i),
    ).toBeInTheDocument();
    expect(screen.getByText(/10 seconds, 30 seconds, or 5 minutes/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('groups all guidance into seven initially collapsed sections', () => {
    const { container } = render(<HelpModal onClose={vi.fn()} />);
    const sections = container.querySelectorAll('details.help-section');

    expect(sections).toHaveLength(7);
    for (const section of sections) {
      expect(section).not.toHaveAttribute('open');
      expect(section.querySelector('summary')).toBeInTheDocument();
      expect(section.querySelector('h4')).toBeInTheDocument();
    }
    expect(container.querySelectorAll('.help-modal-content > h4')).toHaveLength(0);
    expect(screen.getByRole('button', { name: 'Close' }).closest('details')).toBeNull();
  });

  it('explains wager help, eligibility, limits, and solo changes', () => {
    render(<HelpModal onClose={vi.fn()} />);

    expect(screen.getByText(/Expand About wagering beside the wager action/)).toHaveTextContent(
      /free center cannot be wagered/,
    );
    expect(screen.getByText(/keeping at most 5 wagers in the final set/)).toHaveTextContent(
      /New picks must be unmarked, non-free spaces/,
    );
    expect(screen.getByText(/keeping at most 5 wagers in the final set/)).toHaveTextContent(
      /when playing alone, they apply immediately/,
    );
    expect(screen.getByText(/group to re-deal your 5x5 board/)).toHaveTextContent(
      /keeping the free center if enabled.*Some tropes may appear again/,
    );
  });

  it('explains configured win patterns and shared versus personal team boards and wagers', () => {
    render(<HelpModal onClose={vi.fn()} />);
    expect(screen.getByText(/Everyone plays on a 5x5 board/)).toHaveTextContent(
      /group approval.*four corners, X \(both diagonals\), or blackout.*Each completed pattern counts/,
    );
    expect(screen.getByText(/Choose 2 to 5 teams/)).toHaveTextContent(
      /same board and wager picks.*team bingo counted once.*personal boards and wagers.*Everyone still votes individually/,
    );
  });

  it('explains conditional host verification, receipt reuse, and CAPTCHA-free existing-game recovery', () => {
    render(<HelpModal onClose={vi.fn()} />);
    expect(screen.getByText(/Optionally use Host Account/)).toHaveTextContent(
      /account hosts create games without a separate recovery password.*Resume to restore the original host seat/,
    );
    const instructions = screen.getByText(/When enabled, human verification is required/);
    expect(instructions).toHaveTextContent(/creating a game or requesting an email sign-in link/);
    expect(instructions).toHaveTextContent(/up to 12 hours.*does not restart that expiry/);
    expect(instructions).toHaveTextContent(/same browser and profile.*Signing out.*new challenge/);
    expect(instructions).toHaveTextContent(
      /Reconnecting and recovering an existing game do not require.*joining unless the maintainer has turned on player verification/,
    );
    expect(instructions).toHaveTextContent(/Retry.*Cancel returns to setup without creating a game or sending a link/);
  });

  it('explains report privacy and draft lifetime without promising offline play or a guaranteed wake lock', () => {
    render(<HelpModal onClose={vi.fn()} />);
    expect(screen.getByText(/Use the bug button beside sound and help/)).toHaveTextContent(
      /before joining or reconnecting.*Details included.*Discord, not to other players.*Closing the window discards the draft/,
    );
    expect(screen.getByText(/Cached pages do not make the game playable offline/)).toHaveTextContent(
      /hosting, joining, and live multiplayer still need a network connection/,
    );
    expect(screen.getByText(/Keep screen awake is on by default when supported/)).toHaveTextContent(
      /browser may deny or release the lock.*game still works without a wake lock/,
    );
  });

  it('explains the single difficulty control and preserves custom-sized reset guidance', () => {
    render(<HelpModal onClose={vi.fn()} />);
    expect(screen.getByText(/Game difficulty is the only pool-size selector/)).toHaveTextContent(
      /both simple and advanced setup.*preserves an existing custom size, such as 35/,
    );
    expect(screen.queryByText(/still allows a manual pool size/)).toBeNull();
    expect(screen.getByText(/Select a player’s name, then View Board/)).toHaveTextContent(
      /arrows wrap through seat order, not alphabetical order/,
    );
  });

  it('gives actionable host recovery and fixed-expiry instructions', () => {
    render(<HelpModal onClose={vi.fn()} />);

    expect(screen.getByText(/open Join a Game, select Are you a Host\?/)).toHaveTextContent(
      /enter the recovery password with the game code/,
    );
    expect(
      screen.getByText(/1 hour, 12 hours \(the default\), 24 hours, 1 week, 30 days, or 90 days/),
    ).toHaveTextContent(/Restart countdown applies the selected duration from now/);
    expect(screen.getByText(/fixed expiry, not an inactivity timer/)).toHaveTextContent(/playing does not pause it/);
  });

  it('expands and collapses a section without closing the modal', () => {
    const onClose = vi.fn();
    render(<HelpModal onClose={onClose} />);
    const summary = screen.getByText('Getting Started');
    const section = summary.closest('details');

    fireEvent.click(summary);
    expect(section).toHaveAttribute('open');
    expect(screen.getByRole('heading', { name: '🎯 Objective' })).toBeVisible();

    fireEvent.click(summary);
    expect(section).not.toHaveAttribute('open');
    expect(onClose).not.toHaveBeenCalled();
  });
});
