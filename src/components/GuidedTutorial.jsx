import { useEffect, useId, useRef, useState } from 'react';

function tutorialSteps(isHost, started) {
  return [
    {
      id: 'sound',
      target: 'sound',
      title: 'Keep the group in earshot',
      body: 'Sound tells you when a vote needs you.',
      action: 'sound',
      label: 'Turn sound on',
    },
    {
      id: 'board',
      target: 'board',
      title: 'Explore your board',
      body: 'Tap any trope to see what it means.',
      action: 'browse',
      label: 'Browse a trope',
    },
    ...(started
      ? [
          {
            id: 'claim',
            target: 'board',
            title: 'Spot it, then claim it',
            body: 'See it happen? Tap the trope and submit it.',
            action: 'browse',
            label: 'Open a trope',
          },
          {
            id: 'votes',
            target: 'board',
            title: 'Your vote matters',
            body: 'Agree or disagree when asked. The group decides what counts.',
          },
          {
            id: 'catch-up',
            target: 'board',
            title: 'Catch up without interrupting play',
            body: 'Missed something? A catch-up appears. Tap View more for the rest.',
          },
        ]
      : [
          {
            id: 'wagers',
            target: 'board',
            title: 'Add a little friendly suspense',
            body: 'Optional: wager on up to five tropes you expect. Tap a trope to pick it.',
            action: 'browse',
            label: 'Explore optional wagers',
          },
          ...(isHost
            ? [
                {
                  id: 'invite',
                  target: 'menu',
                  title: 'Bring everyone in',
                  body: 'Share the game code. Menu also has an invite link and QR code.',
                  action: 'menu',
                  label: 'Open Menu',
                },
                {
                  id: 'start',
                  target: 'start',
                  title: 'Start when everyone is ready',
                  body: 'Tap Start Game in Players when your group is ready. Wagers lock then.',
                },
              ]
            : [
                {
                  id: 'ready',
                  target: 'players',
                  title: 'Ready for movie night',
                  body: "Choose I'm ready in Players.",
                },
              ]),
        ]),
    {
      id: 'menu',
      target: 'menu',
      title: isHost ? 'Your host essentials' : 'Keep useful tools close',
      body: isHost
        ? 'Menu has your host tools. Tap ? anytime for full help.'
        : 'Menu has more tools. Tap ? anytime for full help.',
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
      body: isHost
        ? 'Host Settings has teams, win patterns and recovery. Find it in Advanced Options.'
        : 'Advanced Options has stats, custom tropes and accessibility.',
      action: 'advanced',
      label: 'Open advanced tools',
    });
    steps.push({
      id: 'calls',
      target: 'board',
      title: 'Call the next moment',
      body: 'Predict what’s coming. Open a trope, then Advanced actions → Call it next.',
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
