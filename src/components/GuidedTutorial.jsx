import { useEffect, useId, useRef, useState } from 'react';

function tutorialSteps(isHost, started) {
  return [
    {
      id: 'sound',
      target: 'sound',
      title: 'Keep the group in earshot',
      body: 'Sound helps you notice when another player needs your approval for a claim, swap, or wager change. Keep device volume on too; you can still play muted.',
      action: 'sound',
      label: 'Turn sound on',
    },
    {
      id: 'board',
      target: 'board',
      title: 'Explore your board',
      body: 'Tap a trope to see what it means and an example. Boards are 5x5. In Shared team board mode, teammates share their board and wager picks; otherwise boards and wagers are personal. Select a player’s name, then View Board, to inspect their live, read-only board, including marks, wagers, calls, and bingo lines. Switch players with the dropdown or side arrows; disconnected players keep their saved boards.',
      action: 'browse',
      label: 'Browse a trope',
    },
    ...(started
      ? [
          {
            id: 'claim',
            target: 'board',
            title: 'Spot it, then claim it',
            body: 'When a trope happens on screen, tap its space and submit it. Submitting counts as your approval; playing alone, the trope is accepted immediately. Accepted tropes mark matching spaces on every board. The host selects win patterns: lines, four corners, X (both diagonals), or blackout. Each completed pattern counts as a bingo and celebrates automatically.',
            action: 'browse',
            label: 'Open a trope',
          },
          {
            id: 'votes',
            target: 'board',
            title: 'Your vote matters',
            body: 'When someone proposes a trope or a swap, a prompt asks you to agree or disagree. The proposer already counts as an approval. You can add an anonymous reason when disagreeing. Close vote hides the prompt; Restore vote reopens it while pending. Closing does not pause the deadline. Advanced options reveals queue controls, then disappears until the next proposal.',
          },
          {
            id: 'catch-up',
            target: 'board',
            title: 'Catch up without interrupting play',
            body: 'If activity happened while you were disconnected, While you were away appears after reconnecting. You missed a vote also appears when a vote finishes without your vote, even while connected. Open View catch-up for outcomes and board changes; your board updates automatically. Dismiss catch-up clears the notice without interrupting a current vote. Only retained recent history is available after a long absence.',
          },
        ]
      : [
          {
            id: 'wagers',
            target: 'board',
            title: 'Add a little friendly suspense',
            body: 'Tap a non-free trope on your board, then choose Wager this trope to predict it will happen. Expand About wagering beside the action to learn more. Pick up to five; your picks lock when the host starts. Playing without wagers is just as valid. Later changes need group approval through Advanced Options → My Tools → Manage Wagers.',
            action: 'browse',
            label: 'Explore optional wagers',
          },
          ...(isHost
            ? [
                {
                  id: 'invite',
                  target: 'menu',
                  title: 'Bring everyone in',
                  body: 'Share the game code, or use Menu to copy an invite link or show a QR code. Players inherit your movie and setup; they do not need to select genres themselves.',
                  action: 'menu',
                  label: 'Open Menu',
                },
                {
                  id: 'start',
                  target: 'start',
                  title: 'Start when everyone is ready',
                  body: "Review your board and optional wagers, then choose I'm ready in Players. Everyone sees the ready count; disconnected players are not marked ready. Wager or board changes clear readiness. Start Game begins play and locks wager picks, but you can start without waiting for everyone to be ready. The guide switches to playing tips when you start.",
                },
              ]
            : [
                {
                  id: 'ready',
                  target: 'players',
                  title: 'Ready for movie night',
                  body: "Review your board and optional wagers, then choose I'm ready in Players, or Not ready to change your mind. Wager or board changes clear readiness. The host can start without waiting for everyone. Tap your own name for stats or to change your name and avatar. If the join flow offers disconnected seats, reclaim your own to restore its board, marks, and wagers, or choose to join as new. New seats need host approval after play starts.",
                },
              ]),
        ]),
    {
      id: 'menu',
      target: 'menu',
      title: isHost ? 'Your host essentials' : 'Keep useful tools close',
      body:
        (isHost
          ? 'Menu keeps sharing and watch controls together. Accepted Tropes and Claim Queue live in Advanced Options → Explore & Stats; Accessibility is in My Tools. Player rows show the latest currently-held badge and latest superlative; open either to see all current awards. Your name opens badge progress, stats, and profile options. Original guest hosts can set a recovery password during host setup or change it later in Advanced Options → Host Settings. Account hosts instead sign in through Host Account and use Your games → Resume to recover their own unexpired games. When enabled, Quick host verification protects new games and email-link requests for up to 12 hours per verified session, not ordinary joining or reconnecting.'
          : 'Advanced Options → Explore & Stats lets you review accepted tropes and queued proposals. My Tools includes Accessibility. Player rows show the latest currently-held badge and latest superlative; open either to see all current awards. Your name opens badge progress, stats, and profile options. You can reopen this tutorial from Menu anytime.') +
        ' Menu → Recommend Permanent Tropes sends name-only or detailed suggestions to the maintainer for review, with an optional reply email; it does not change this game. Use the bug button beside sound and help to Report a problem, even before joining. Review Details included before sending your report to the maintainer through Discord; failed delivery keeps your text for retry while the window stays open.',
      action: 'menu',
      label: 'Open Menu',
    },
  ];
}

function TutorialFlow({
  isHost,
  started,
  soundMuted,
  suspended = false,
  onEnableSound,
  onBrowse,
  onMenu,
  onAdvanced,
  onPause,
  onDisable,
  onFinish,
}) {
  const [index, setIndex] = useState(0);
  const [advanced, setAdvanced] = useState(false);
  const [anchor, setAnchor] = useState(null);
  const [position, setPosition] = useState({ left: 12, bottom: 12 });
  const [blocked, setBlocked] = useState(() => !!document.querySelector('.modal'));
  const cardRef = useRef(null);
  const titleId = useId();
  const descriptionId = useId();
  const steps = tutorialSteps(isHost, started);
  if (advanced) {
    steps.push({
      id: 'advanced',
      target: 'menu',
      title: isHost ? 'Optional host controls' : 'Make the game your own',
      body:
        (isHost
          ? 'Open Menu → Advanced Options → Host Settings for session controls. Only the original guest host can set or replace the recovery password; account hosts use account recovery instead. For a lost player session, open the receiving player\'s options → Recover player from. Choose Immediate, 10 seconds, 30 seconds, or 5 minutes. Timed recovery shows a countdown to you and the old player, who can stop it with "I\'m still playing". You can cancel too. Reset Game starts a new watch. Game difficulty is the only pool-size selector: Simplest 25, Easy 30, Medium 40 (default), Hard 50, or Extreme 60. It is also available during host setup; boards stay 5x5. My Tools → Submit Custom Trope can replace any pool trope, including accepted ones or ones not on your board. Approval removes old marks, wagers, and successful-call markers (possibly losing bingos); the replacement starts unmarked to claim later. You can also add a custom trope to the pool unmarked without replacing one, or claim that it happened. Dark mode starts on every app load. My Tools → Light mode is a manual override for the current session only.'
          : 'Advanced Options groups tools into Explore & Stats and My Tools. Explore & Stats includes the trope pool, accepted tropes, claim queue, game stats, and marathon history. My Tools includes Accessibility, wager management, custom tropes, board swapping, and Board Focus. Submit Custom Trope can replace any trope in the game pool, including accepted ones or ones not on your board. Group approval removes the old marks, wagers, and successful-call markers (possibly losing bingos) and adds the replacement unmarked to claim later. You can also add a custom trope to the pool unmarked without replacing one, or claim that it happened. Dark mode starts on every app load. My Tools → Light mode is a manual override for the current session only.') +
        ' Hosts configure 2 to 5 teams and win patterns in Host Settings → Win patterns & teams. Live rule changes need a vote. Shared teams share boards and wagers and count each team bingo once; own-board teams add individual bingos.',
      action: 'advanced',
      label: 'Open advanced tools',
    });
    steps.push({
      id: 'calls',
      target: 'board',
      title: 'Call the next moment',
      body: "During play, open an unaccepted trope on your board, choose Advanced actions, then Call it next. This is a prediction, not a claim. If another trope is accepted first, you can keep or drop your call. Tap a player's call score to learn what the numbers mean.",
      action: started ? 'browse' : undefined,
      label: 'Open a trope',
    });
  }
  const step = steps[Math.min(index, steps.length - 1)];
  const last = index >= steps.length - 1;

  useEffect(() => {
    const findTarget = () =>
      step.target === 'board'
        ? document.querySelector('[data-tutorial="board"] .bingo-cell:not(.free-space):not(.marked)') ||
          document.querySelector('[data-tutorial="board"] .bingo-cell:not(.free-space)')
        : step.target === 'players'
          ? document.querySelector('[data-tutorial="players"] [aria-label="Your player options"]') ||
            document.querySelector('[data-tutorial="players"]')
          : document.querySelector(`[data-tutorial="${step.target}"]`);
    const target = findTarget();
    const initialBounds = target?.getBoundingClientRect();
    if (initialBounds?.height && (initialBounds.top < 0 || initialBounds.bottom > window.innerHeight)) {
      target.scrollIntoView?.({ behavior: 'instant', block: 'center' });
    }
    function measure() {
      const modalOpen = suspended || !!document.querySelector('.modal, .game-menu-panel');
      setBlocked(modalOpen);
      const cardHeight = cardRef.current
        ? Math.max(cardRef.current.getBoundingClientRect().height, cardRef.current.scrollHeight + 2)
        : 260;
      let bounds = findTarget()?.getBoundingClientRect();
      if (
        !modalOpen &&
        bounds?.height &&
        bounds.top > 12 &&
        Math.max(bounds.top - 24, window.innerHeight - bounds.bottom - 24) <
          Math.min(cardHeight, window.innerHeight - 24)
      ) {
        window.scrollBy?.({ top: bounds.top - 12, behavior: 'instant' });
        bounds = findTarget()?.getBoundingClientRect();
      }
      const left = Math.max(4, bounds?.left || 0);
      const top = Math.max(4, bounds?.top || 0);
      const width = Math.min(bounds?.right || 0, window.innerWidth - 4) - left;
      const height = Math.min(bounds?.bottom || 0, window.innerHeight - 4) - top;
      const next = !modalOpen && width > 0 && height > 0 ? { left, top, width, height } : null;
      setAnchor((previous) => (JSON.stringify(previous) === JSON.stringify(next) ? previous : next));
      const cardWidth = Math.min(360, window.innerWidth - 24);
      const availableBelow = next ? Math.max(0, window.innerHeight - (next.top + next.height) - 24) : 0;
      const availableAbove = next ? Math.max(0, next.top - 24) : 0;
      const below = availableBelow >= cardHeight || availableBelow >= availableAbove;
      const maxHeight = next ? Math.max(1, below ? availableBelow : availableAbove) : window.innerHeight - 24;
      const cardTop = next
        ? below
          ? next.top + next.height + 12
          : next.top - Math.min(cardHeight, maxHeight) - 12
        : Math.max(12, window.innerHeight - Math.min(cardHeight, maxHeight) - 12);
      const nextPosition = {
        left: Math.max(12, Math.min(next?.left || 12, window.innerWidth - cardWidth - 12)),
        top: cardTop,
        maxHeight,
      };
      setPosition((previous) => (JSON.stringify(previous) === JSON.stringify(nextPosition) ? previous : nextPosition));
    }
    measure();
    const observer = new MutationObserver(measure);
    observer.observe(document.body, { childList: true, subtree: true });
    const resizeObserver = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    if (cardRef.current) resizeObserver?.observe(cardRef.current);
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, true);
    return () => {
      observer.disconnect();
      resizeObserver?.disconnect();
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', measure, true);
    };
  }, [step.target, step.id, suspended, blocked]);

  useEffect(() => {
    if (!blocked) cardRef.current?.focus({ preventScroll: true });
  }, [step.id, blocked]);

  if (blocked || suspended) return null;
  const actions = {
    sound: onEnableSound,
    browse: onBrowse,
    menu: onMenu,
    advanced: onAdvanced,
  };
  const showAction = step.action && (step.action !== 'sound' || soundMuted);

  return (
    <div className="tutorial-overlay">
      {anchor && (
        <div
          className="tutorial-spotlight"
          aria-hidden="true"
          style={{ left: anchor.left, top: anchor.top, width: anchor.width, height: anchor.height }}
        />
      )}
      <section
        className="tutorial-card"
        style={position}
        role="dialog"
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
        tabIndex={-1}
        ref={cardRef}
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            event.stopPropagation();
            onPause();
          }
        }}
      >
        <div className="tutorial-topline">
          <span>
            {isHost ? 'Host guide' : 'Player guide'} · {started ? 'Playing' : 'Getting ready'} · {index + 1} /{' '}
            {steps.length}
          </span>
          <button className="icon-btn" onClick={onPause} aria-label="Pause tutorial" title="Pause tutorial">
            ✕
          </button>
        </div>
        <h3 id={titleId}>{step.title}</h3>
        <p id={descriptionId}>{step.body}</p>
        {step.action === 'sound' && !soundMuted && <p className="tutorial-sound-status">Sound is on.</p>}
        {showAction && (
          <button className="btn tutorial-action" onClick={actions[step.action]}>
            {step.label}
          </button>
        )}
        <div className="tutorial-navigation">
          <button
            className="icon-btn"
            disabled={index === 0}
            onClick={() => setIndex((value) => value - 1)}
            aria-label="Previous tutorial step"
            title="Previous step"
          >
            ←
          </button>
          <button className="btn primary" onClick={() => (last ? onFinish() : setIndex((value) => value + 1))}>
            {last ? 'Finish guide' : 'Next'}
          </button>
        </div>
        {last && !advanced && (
          <button
            className="btn"
            onClick={() => {
              setAdvanced(true);
              setIndex(steps.length);
            }}
          >
            Explore advanced options
          </button>
        )}
        <button className="tutorial-skip" onClick={onDisable}>
          Skip tutorial on this device
        </button>
      </section>
    </div>
  );
}

export default function GuidedTutorial(props) {
  return <TutorialFlow key={`${props.isHost}:${props.started}`} {...props} />;
}
