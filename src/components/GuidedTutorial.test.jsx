import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import GuidedTutorial from './GuidedTutorial.jsx';

function props(overrides = {}) {
  return {
    isHost: false,
    started: false,
    soundMuted: true,
    onEnableSound: vi.fn(),
    onBrowse: vi.fn(),
    onMenu: vi.fn(),
    onAdvanced: vi.fn(),
    onPause: vi.fn(),
    onDisable: vi.fn(),
    onFinish: vi.fn(),
    ...overrides,
  };
}

describe('GuidedTutorial', () => {
  it('teaches sound, browsing, and optional pre-game wagers with real action callbacks', () => {
    const callbacks = props();
    render(<GuidedTutorial {...callbacks} />);
    expect(screen.getByRole('dialog')).toHaveAccessibleName('Keep the group in earshot');
    expect(callbacks.onEnableSound).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Turn sound on' }));
    expect(callbacks.onEnableSound).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByText(/Select a player’s name, then View Board/)).toHaveTextContent(
      /live, read-only board.*dropdown or side arrows/,
    );
    expect(screen.getByText(/In Shared team board mode/)).toHaveTextContent(
      /teammates share their board and wager picks; otherwise boards and wagers are personal/,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Browse a trope' }));
    expect(callbacks.onBrowse).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByRole('heading', { name: 'Add a little friendly suspense' })).toBeInTheDocument();
    expect(screen.getByText(/Expand About wagering beside the action/)).toHaveTextContent(/Pick up to five/);
    fireEvent.click(screen.getByRole('button', { name: 'Explore optional wagers' }));
    expect(callbacks.onBrowse).toHaveBeenCalledTimes(2);
  });

  it('switches to gameplay steps when the watch starts', () => {
    const callbacks = props();
    const { rerender } = render(<GuidedTutorial {...callbacks} />);
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    rerender(<GuidedTutorial {...callbacks} started />);
    expect(screen.getByRole('heading', { name: 'Keep the group in earshot' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByRole('heading', { name: 'Spot it, then claim it' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Explore optional wagers' })).toBeNull();
  });

  it('offers host setup controls and a separate optional advanced branch', () => {
    const callbacks = props({ isHost: true, soundMuted: false });
    render(<GuidedTutorial {...callbacks} />);
    expect(screen.getByText('Sound is on.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Turn sound on' })).toBeNull();
    for (let index = 0; index < 4; index++) fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByRole('heading', { name: 'Start when everyone is ready' })).toBeInTheDocument();
    expect(screen.getByText(/choose I'm ready in Players/)).toHaveTextContent(
      /start without waiting for everyone to be ready/,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.queryByRole('button', { name: 'Toggle light/dark mode' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Explore advanced options' }));
    expect(screen.getByRole('heading', { name: 'Optional host controls' })).toBeInTheDocument();
    expect(
      screen.getByText(/Only the original guest host can set or replace the recovery password/),
    ).toBeInTheDocument();
    expect(screen.getByText(/Game difficulty is the only pool-size selector/)).toHaveTextContent(
      /also available during host setup; boards stay 5x5/,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Open advanced tools' }));
    expect(callbacks.onAdvanced).toHaveBeenCalledTimes(1);
  });

  it('explains how to reclaim a disconnected seat or join as new', () => {
    render(<GuidedTutorial {...props()} />);
    for (let index = 0; index < 3; index++) fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByRole('heading', { name: 'Ready for movie night' })).toBeInTheDocument();
    expect(screen.getByText(/choose I'm ready in Players, or Not ready/)).toHaveTextContent(
      /Wager or board changes clear readiness.*host can start without waiting/,
    );
    expect(screen.getByText(/reclaim your own to restore its board, marks, and wagers/)).toBeInTheDocument();
    expect(screen.getByText(/New seats need host approval after play starts/)).toBeInTheDocument();
  });

  it('lists current menu groups in the optional advanced branch', () => {
    render(<GuidedTutorial {...props()} />);
    for (let index = 0; index < 4; index++) fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    fireEvent.click(screen.getByRole('button', { name: 'Explore advanced options' }));

    expect(
      screen.getByText(
        /Explore & Stats includes the trope pool, accepted tropes, claim queue, game stats, and marathon history/,
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        /My Tools includes Accessibility, wager management, custom tropes, board swapping, and Board Focus/,
      ),
    ).toBeInTheDocument();
  });

  it.each([true, false])('describes the visible awards and how to see the full list (host: %s)', (isHost) => {
    render(<GuidedTutorial {...props({ isHost })} />);
    while (screen.queryByRole('button', { name: 'Next', exact: true })) {
      fireEvent.click(screen.getByRole('button', { name: 'Next', exact: true }));
    }

    expect(screen.getByText(/latest currently-held badge and latest superlative/)).toHaveTextContent(
      /open either to see all current awards/,
    );
    expect(screen.getByText(/Use the bug button beside sound and help/)).toHaveTextContent(
      /even before joining.*Details included.*Discord.*failed delivery keeps your text for retry/,
    );
    if (isHost) {
      expect(screen.getByText(/Quick host verification protects new games and email-link requests/)).toHaveTextContent(
        /up to 12 hours per verified session, not ordinary joining or reconnecting/,
      );
    }
    expect(screen.queryByText(/several shared badges and multiple superlatives/)).toBeNull();
  });

  it('allows skipping, pausing with Escape, and finishing', () => {
    const callbacks = props();
    render(<GuidedTutorial {...callbacks} />);
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(callbacks.onPause).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Skip tutorial on this device' }));
    expect(callbacks.onDisable).toHaveBeenCalledTimes(1);
    while (screen.queryByRole('button', { name: 'Next', exact: true }))
      fireEvent.click(screen.getByRole('button', { name: 'Next', exact: true }));
    fireEvent.click(screen.getByRole('button', { name: 'Finish guide' }));
    expect(callbacks.onFinish).toHaveBeenCalledTimes(1);
  });

  it.each([true, false])('teaches calls only after opting into advanced guidance (host: %s)', (isHost) => {
    const callbacks = props({ isHost, started: true });
    render(<GuidedTutorial {...callbacks} />);
    while (screen.queryByRole('button', { name: 'Next', exact: true })) {
      expect(screen.queryByRole('heading', { name: 'Call the next moment' })).toBeNull();
      fireEvent.click(screen.getByRole('button', { name: 'Next', exact: true }));
    }
    expect(screen.queryByRole('heading', { name: 'Call the next moment' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Explore advanced options' }));
    fireEvent.click(screen.getByRole('button', { name: 'Next', exact: true }));
    expect(screen.getByRole('heading', { name: 'Call the next moment' })).toBeInTheDocument();
    expect(screen.getByText(/Advanced actions, then Call it next/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Open a trope' }));
    expect(callbacks.onBrowse).toHaveBeenCalledTimes(1);
  });

  it('explains where hosts can set or replace a recovery password', () => {
    render(<GuidedTutorial {...props({ isHost: true })} />);
    while (!screen.queryByRole('heading', { name: 'Your host essentials' })) {
      fireEvent.click(screen.getByRole('button', { name: 'Next', exact: true }));
    }
    expect(screen.getByText(/set a recovery password during host setup/)).toBeInTheDocument();
    expect(screen.getByText(/Account hosts instead sign in through Host Account/)).toHaveTextContent(
      /Your games → Resume to recover their own unexpired games/,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Explore advanced options' }));
    expect(screen.getByRole('heading', { name: 'Optional host controls' })).toBeInTheDocument();
    expect(screen.getByText(/Only the original guest host can set or replace the recovery password/)).toHaveTextContent(
      /account hosts use account recovery instead/,
    );
  });

  it('explains automatic proposer approval and solo acceptance during live play', () => {
    render(<GuidedTutorial {...props({ started: true })} />);
    while (!screen.queryByRole('heading', { name: 'Spot it, then claim it' }))
      fireEvent.click(screen.getByRole('button', { name: 'Next', exact: true }));
    expect(screen.getByText(/Submitting counts as your approval; playing alone/)).toBeInTheDocument();
    expect(screen.getByText(/The host selects win patterns/)).toHaveTextContent(
      /four corners, X \(both diagonals\), or blackout.*Each completed pattern counts as a bingo/,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Next', exact: true }));
    expect(screen.getByText(/The proposer already counts as an approval/)).toBeInTheDocument();
    expect(screen.getByText(/Close vote hides the prompt; Restore vote reopens it while pending/)).toHaveTextContent(
      /Closing does not pause the deadline/,
    );
    expect(screen.getByText(/Advanced options reveals queue controls, then disappears/)).toBeInTheDocument();
  });

  it.each([true, false])('teaches reconnect and missed-vote catch-up during play (host: %s)', (isHost) => {
    render(<GuidedTutorial {...props({ isHost, started: true })} />);
    while (!screen.queryByRole('heading', { name: 'Catch up without interrupting play' }))
      fireEvent.click(screen.getByRole('button', { name: 'Next', exact: true }));
    expect(screen.getByText(/While you were away appears after reconnecting/)).toHaveTextContent(
      /vote finishes without your vote, even while connected/,
    );
    expect(screen.getByText(/Open View catch-up/)).toHaveTextContent(
      /board updates automatically.*Dismiss catch-up.*Only retained recent history/,
    );
    expect(screen.queryByRole('button', { name: 'Open a trope' })).toBeNull();
  });

  it.each(['modal', 'game-menu-panel'])(
    'pauses behind %s and resumes without losing the current step',
    async (className) => {
      const { rerender } = render(
        <>
          <GuidedTutorial {...props()} />
          <div />
        </>,
      );
      fireEvent.click(screen.getByRole('button', { name: 'Next' }));
      rerender(
        <>
          <GuidedTutorial {...props()} />
          <div className={className}>A gameplay popup</div>
        </>,
      );
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
      rerender(
        <>
          <GuidedTutorial {...props()} />
          <div />
        </>,
      );
      expect(await screen.findByRole('dialog')).toHaveAccessibleName('Explore your board');
    },
  );
  it('immediately yields to external celebrations or focus mode and retains its step', async () => {
    const callbacks = props();
    const { rerender } = render(<GuidedTutorial {...callbacks} />);
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    rerender(<GuidedTutorial {...callbacks} suspended />);
    expect(screen.queryByRole('dialog')).toBeNull();
    rerender(<GuidedTutorial {...callbacks} suspended={false} />);
    expect(await screen.findByRole('dialog')).toHaveAccessibleName('Explore your board');
  });
  it('keeps a tall mobile tip clear of its highlighted control', async () => {
    const originalWidth = window.innerWidth;
    const originalHeight = window.innerHeight;
    let targetTop = 263;
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 320 });
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 600 });
    const scroll = vi.spyOn(window, 'scrollBy').mockImplementation(({ top }) => {
      targetTop -= top;
    });
    const bounds = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function () {
      if (this.dataset.tutorial === 'sound') return new DOMRect(270, targetTop, 36, 40);
      if (this.classList.contains('tutorial-card')) return new DOMRect(12, 0, 296, 300);
      return new DOMRect();
    });
    try {
      await act(async () => {
        render(
          <>
            <button data-tutorial="sound">Sound control</button>
            <GuidedTutorial {...props()} />
          </>,
        );
        await new Promise((resolve) => setTimeout(resolve, 0));
      });
      const card = screen.getByRole('dialog');
      expect(scroll).toHaveBeenCalledWith({ top: 251, behavior: 'instant' });
      expect(parseFloat(card.style.top)).toBeGreaterThanOrEqual(targetTop + 40 + 12);
      expect(parseFloat(card.style.top) + 300).toBeLessThanOrEqual(600);
    } finally {
      bounds.mockRestore();
      scroll.mockRestore();
      Object.defineProperty(window, 'innerWidth', { configurable: true, value: originalWidth });
      Object.defineProperty(window, 'innerHeight', { configurable: true, value: originalHeight });
    }
  });
});
