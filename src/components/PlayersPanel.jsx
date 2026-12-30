import SuperlativeBadge from './SuperlativeBadge.jsx';
import { TEAM_INFO } from '../utils/teams.js';

export default function PlayersPanel({
  players,
  hostIds = [],
  myId,
  isHost,
  wagerCount,
  maxWagers,
  started,
  bingoCounts,
  onKick,
  onEditSelf,
  onManagePlayer,
  onViewPlayerStats,
  callStats = {},
  onCallScoreClick,
  latestAwards = {},
  onAwardClick,
  onSetReady,
  readyPending = false,
  connected = true,
  teams,
  teamStandings = [],
  onSetTeam,
}) {
  const orderedPlayers = teams ? [...players].sort((left, right) => (left.team ?? 0) - (right.team ?? 0)) : players;
  const canSetTeam = (playerId) =>
    !!teams && (isHost || (playerId === myId && !started && teams.assignment === 'random'));
  return (
    <aside className="players-panel" data-tutorial="players">
      <h3>Players</h3>
      {teams && (
        <ul className="team-standings" aria-label="Team standings">
          {teamStandings.map((entry) => (
            <li key={entry.team}>
              <strong>
                {entry.emoji} {entry.name}
              </strong>{' '}
              · {entry.bingos} bingo{entry.bingos === 1 ? '' : 's'} · {entry.members.length} player
              {entry.members.length === 1 ? '' : 's'}
            </li>
          ))}
        </ul>
      )}
      {!started && (
        <div className="ready-check">
          <p className="hint" role="status" aria-live="polite">
            {players.filter((player) => player.connected && player.ready).length} / {players.length} players ready
          </p>
          <button
            type="button"
            className="btn primary"
            aria-pressed={players.find((player) => player.id === myId)?.ready === true}
            disabled={readyPending || !connected}
            onClick={() => onSetReady?.(!players.find((player) => player.id === myId)?.ready)}
          >
            {readyPending
              ? 'Saving readiness…'
              : players.find((player) => player.id === myId)?.ready
                ? 'Not ready'
                : "I'm ready"}
          </button>
          <p className="hint">
            Review your board and optional wagers. The host can start without waiting for everyone.
          </p>
        </div>
      )}
      <ul className="players-list">
        {orderedPlayers.map((p) => {
          const wageredMarked = p.wagered.filter((i) => p.marked.includes(i)).length;
          const calls = callStats[p.id] || {};
          const latest = latestAwards[p.id] || {};
          const distinctions = [latest.superlative, latest.badge].filter(Boolean);
          return (
            <li key={p.id}>
              <div className="player-row">
                {p.id === myId ? (
                  <button className="player-profile-button" onClick={onEditSelf} aria-label="Your player options">
                    {p.avatar ? `${p.avatar} ` : ''}
                    {p.name}
                    {!p.connected ? ' (disconnected)' : ''}
                  </button>
                ) : isHost ? (
                  <button className="player-profile-button" onClick={() => isHost && onManagePlayer(p)}>
                    {p.avatar ? `${p.avatar} ` : ''}
                    {p.name}
                    {!p.connected ? ' (disconnected)' : ''}
                  </button>
                ) : (
                  <button className="player-profile-button" onClick={() => onViewPlayerStats?.(p)}>
                    {p.avatar ? `${p.avatar} ` : ''}
                    {p.name}
                    {!p.connected ? ' (disconnected)' : ''}
                  </button>
                )}
                <span>
                  {hostIds.includes(p.id) && <span className="tag">HOST</span>}{' '}
                  {!started && <span className="tag">{p.connected && p.ready ? 'READY' : 'NOT READY'}</span>}
                  {isHost && p.id !== myId && (
                    <button className="btn disagree kick-btn" onClick={() => onKick(p.id, p.name)}>
                      Remove
                    </button>
                  )}
                </span>
              </div>
              <div className="hint player-stats">
                {teams && TEAM_INFO[p.team] && (
                  <>
                    {canSetTeam(p.id) ? (
                      <select
                        className="team-select"
                        aria-label={`Team for ${p.name}`}
                        value={p.team}
                        disabled={!connected}
                        onChange={(event) => onSetTeam?.(p.id, Number(event.target.value))}
                      >
                        {TEAM_INFO.slice(0, teams.count).map((team, index) => (
                          <option key={team.name} value={index}>
                            {team.emoji} {team.name}
                          </option>
                        ))}
                      </select>
                    ) : (
                      `${TEAM_INFO[p.team].emoji} ${TEAM_INFO[p.team].name}`
                    )}
                    {' · '}
                  </>
                )}
                {p.marked.length} marked · {bingoCounts[p.id] || 0} bingo{(bingoCounts[p.id] || 0) === 1 ? '' : 's'}
                {p.wagered.length > 0 && ` · ${wageredMarked}/${p.wagered.length} wagered marked`}
                {calls.made > 0 && (
                  <>
                    {' · '}
                    <button
                      className="player-profile-button"
                      onClick={() => onCallScoreClick?.(p)}
                      title="About call-it scores"
                    >
                      📣 {calls.correct || 0}/{calls.made} calls
                    </button>
                  </>
                )}
              </div>
              {distinctions.length > 0 && (
                <div className="player-awards" aria-label={`${p.name} awards`}>
                  {distinctions.map((award) => (
                    <SuperlativeBadge key={award.id} award={award} onClick={() => onAwardClick?.(p, award)} />
                  ))}
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {!started && (
        <>
          <p className="hint">
            Tap a space to <strong>wager</strong> on up to {maxWagers} tropes you think are extra likely to happen.
            Wagers lock once the game starts.
          </p>
          <p className="hint">
            Wagered: {wagerCount} / {maxWagers}
          </p>
        </>
      )}
    </aside>
  );
}
