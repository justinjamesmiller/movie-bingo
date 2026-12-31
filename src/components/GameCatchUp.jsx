import { useState } from 'react';

const PREVIEW_COUNT = 3;

function describeVote(vote) {
  const subject =
    vote.kind === 'wagerChange'
      ? 'Wager changes'
      : vote.kind === 'reroll'
        ? 'A new board'
        : vote.kind === 'rules'
          ? `Rule change (${vote.text})`
          : vote.kind === 'replace'
            ? `Replacing "${vote.text}"${vote.replacementText ? ` with "${vote.replacementText}" (unmarked)` : ''}`
            : vote.poolOnly
              ? `Adding "${vote.text}" to the pool unmarked`
              : vote.kind === 'unmark'
                ? `Unmarking "${vote.text}"`
                : `"${vote.text}"`;
  return `${subject}: ${vote.approved ? 'approved' : 'did not reach majority approval'}${vote.missed ? ' — you did not vote' : ''}.`;
}

export default function GameCatchUp({ summary, onDismiss }) {
  const [expanded, setExpanded] = useState(false);
  if (!summary) return null;
  const missed = summary.votes.filter((vote) => vote.missed).length;
  const boardChanges = [
    summary.boardChanged && 'Your board was changed or re-dealt.',
    summary.addedMarks.length > 0 && `New marks on your board: ${summary.addedMarks.join(', ')}.`,
    summary.removedMarks.length > 0 && `Marks removed from your board: ${summary.removedMarks.join(', ')}.`,
  ].filter(Boolean);
  const items = [
    ...boardChanges.map((text) => ({ key: text, text })),
    ...summary.votes.map((vote) => ({ key: `vote-${vote.id}`, group: 'Completed votes', text: describeVote(vote) })),
    ...summary.activity.map((entry) => ({ key: `activity-${entry.id}`, group: 'Recent activity', text: entry.text })),
  ];
  const visible = expanded ? items : items.slice(0, PREVIEW_COUNT);
  const hidden = items.length - visible.length;

  function dismiss() {
    setExpanded(false);
    onDismiss();
  }

  return (
    <section className="catch-up-panel" aria-label="Game catch-up">
      <div role="status" aria-live="polite">
        <h3>{summary.reconnected ? 'While you were away' : 'You missed a vote'}</h3>
        {missed > 0 && (
          <p>
            {missed} vote{missed === 1 ? '' : 's'} completed without you.
          </p>
        )}
        <p>Your board is up to date with the latest activity.</p>
      </div>
      <div className="catch-up-items">
        {visible
          .filter((item) => !item.group)
          .map((item) => (
            <p key={item.key}>{item.text}</p>
          ))}
        {['Completed votes', 'Recent activity'].map((group) => {
          const entries = visible.filter((item) => item.group === group);
          return entries.length ? (
            <div key={group}>
              <h4>{group}</h4>
              <ul>
                {entries.map((item) => (
                  <li key={item.key}>{item.text}</li>
                ))}
              </ul>
            </div>
          ) : null;
        })}
        {summary.historyLimited && !hidden && (
          <p className="hint">Showing recent activity. Older entries may no longer be available.</p>
        )}
      </div>
      {hidden > 0 && (
        <button type="button" className="btn" onClick={() => setExpanded(true)}>
          View more ({hidden})
        </button>
      )}{' '}
      <button type="button" className="btn" onClick={dismiss}>
        Dismiss catch-up
      </button>
    </section>
  );
}
