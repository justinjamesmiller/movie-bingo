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
  if (!summary) return null;
  const missed = summary.votes.filter((vote) => vote.missed).length;
  return (
    <section className="catch-up-panel" aria-label="Game catch-up">
      <div role="status" aria-live="polite">
        <h3>{summary.reconnected ? 'While you were away' : 'You missed a vote'}</h3>
        {missed > 0 && (
          <p>
            {missed} vote{missed === 1 ? '' : 's'} completed without your vote.
          </p>
        )}
        <p>Your board is up to date. Catch up below without interrupting the current game.</p>
      </div>
      <details>
        <summary>View catch-up</summary>
        {summary.boardChanged && <p>Your board was changed or re-dealt.</p>}
        {summary.addedMarks.length > 0 && <p>New marks on your board: {summary.addedMarks.join(', ')}.</p>}
        {summary.removedMarks.length > 0 && <p>Marks removed from your board: {summary.removedMarks.join(', ')}.</p>}
        {summary.votes.length > 0 && (
          <>
            <h4>Completed votes</h4>
            <ul>
              {summary.votes.map((vote) => (
                <li key={vote.id}>{describeVote(vote)}</li>
              ))}
            </ul>
          </>
        )}
        {summary.activity.length > 0 && (
          <>
            <h4>Recent activity</h4>
            <ul>
              {summary.activity.map((entry) => (
                <li key={entry.id}>{entry.text}</li>
              ))}
            </ul>
          </>
        )}
        {summary.historyLimited && (
          <p className="hint">Showing recent activity. Older entries may no longer be available.</p>
        )}
      </details>
      <button type="button" className="btn" onClick={onDismiss}>
        Dismiss catch-up
      </button>
    </section>
  );
}
