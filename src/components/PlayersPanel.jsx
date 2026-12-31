import { useState } from 'react';
import SuperlativeBadge from './SuperlativeBadge.jsx';
import { MAX_TEAM_NAME_LENGTH, TEAM_INFO, getTeamName } from '../utils/teams.js';

function RenameTeam({ entry, disabled, onRename }) {
  const [draft, setDraft] = useState(null);
  if (draft === null) {
    return (
      <button
        type="button"
        className="player-profile-button"
        aria-label={`Rename ${entry.name}`}
        title="Rename team"
        disabled={disabled}
        onClick={() => setDraft(entry.name)}
      >
        ✏️
      </button>
    );
  }
  return (
    <form
      className="team-rename"
      onSubmit={(event) => {
        event.preventDefault();
        onRename?.(entry.team, draft);
        setDraft(null);
      }}
    >
      <input
        aria-label={`New name for ${entry.name}`}
        value={draft}
        maxLength={MAX_TEAM_NAME_LENGTH}
        onChange={(event) => setDraft(event.target.value)}
        autoFocus
      />
      <button type="submit" className="btn primary" disabled={disabled}>
        Save
      </button>
      <button type="button" className="btn" onClick={() => setDraft(null)}>
        Cancel
      </button>
    </form>
  );
}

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
  onStartGame,
  readyPending = false,
  connected = true,
  teams,
  teamStandings = [],
  onSetTeam,
  teamNames,
  onRenameTeam,
}) {
  const orderedPlayers = teams ? [...players].sort((left, right) => (left.team ?? 0) - (right.team ?? 0)) : players;
  const sharedBoards = teams?.mode === 'shared';
  const soloHost = isHost && players.length === 1;
  const boardStats = (player, bingos) =>
    [
      `${player.marked.length} marked`,
      `${bingos} bingo${bingos === 1 ? '' : 's'}`,
      player.wagered.length > 0 &&
        `${player.wagered.filter((i) => player.marked.includes(i)).length}/${player.wagered.length} wagered marked`,
    ]
      .filter(Boolean)
      .join(' · ');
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
              ·{' '}
              {sharedBoards
                ? // The viewer's own copy includes wager picks that are still saving.
                  boardStats(entry.members.find((player) => player.id === myId) || entry.members[0], entry.bingos)
                : `${entry.bingos} bingo${entry.bingos === 1 ? '' : 's'}`}{' '}
              · {entry.members.length} player
              {entry.members.length === 1 ? '' : 's'}
              {(isHost || entry.members.some((player) => player.id === myId)) && (
                <>
                  {' '}
                  <RenameTeam entry={entry} disabled={!connected} onRename={onRenameTeam} />
                </>
              )}
            </li>
          ))}
        </ul>
      )}
      {!started && (
        <div className="ready-check">
          {!soloHost && (
            <p className="hint" role="status" aria-live="polite">
              {players.filter((player) => player.connected && player.ready).length} / {players.length} players ready
            </p>
          )}
          <div className="ready-check-actions">
            {!soloHost && (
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
            )}
            {isHost && (
              <button
                type="button"
                className="btn primary"
                data-tutorial="start"
                disabled={!connected}
                onClick={onStartGame}
              >
                Start Game
              </button>
            )}
          </div>
          <p className="hint">
            Review your board and optional wagers.
            {!soloHost && ' The host can start without waiting for everyone.'}
          </p>
        </div>
      )}
      <ul className="players-list">
        {orderedPlayers.map((p) => {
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
                    {isHost ? (
                      <select
                        className="team-select"
                        aria-label={`Team for ${p.name}`}
                        value={p.team}
                        disabled={!connected}
                        onChange={(event) => onSetTeam?.(p.id, Number(event.target.value))}
                      >
                        {TEAM_INFO.slice(0, teams.count).map((team, index) => (
                          <option key={team.name} value={index}>
                            {team.emoji} {getTeamName(teamNames, index)}
                          </option>
                        ))}
                      </select>
                    ) : (
                      `${TEAM_INFO[p.team].emoji} ${getTeamName(teamNames, p.team)}`
                    )}
                  </>
                )}
                {!sharedBoards && (
                  <>
                    {teams && TEAM_INFO[p.team] && ' · '}
                    {boardStats(p, bingoCounts[p.id] || 0)}
                  </>
                )}
                {calls.made > 0 && (
                  <>
                    {(!sharedBoards || TEAM_INFO[p.team]) && ' · '}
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
