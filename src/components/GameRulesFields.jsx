import { WIN_PATTERN_OPTIONS } from '../utils/bingoLines.js';
import { MAX_TEAMS, MIN_TEAMS } from '../utils/teams.js';

const DEFAULT_TEAMS = { mode: 'shared', assignment: 'random', count: MIN_TEAMS };

export default function GameRulesFields({ idPrefix, winPatterns, teams, onChange }) {
  function togglePattern(id) {
    const next = winPatterns.includes(id) ? winPatterns.filter((entry) => entry !== id) : [...winPatterns, id];
    if (next.length > 0) onChange({ winPatterns: next, teams });
  }

  function updateTeams(changes) {
    onChange({ winPatterns, teams: { ...teams, ...changes } });
  }

  return (
    <div className="game-rules-fields">
      <fieldset>
        <legend>Ways to win</legend>
        {WIN_PATTERN_OPTIONS.map((option) => (
          <label key={option.id} className="checkbox-label">
            <input
              type="checkbox"
              checked={winPatterns.includes(option.id)}
              disabled={winPatterns.length === 1 && winPatterns[0] === option.id}
              onChange={() => togglePattern(option.id)}
            />
            {option.label}
          </label>
        ))}
        <p className="hint">Each completed pattern counts as one bingo.</p>
      </fieldset>
      <fieldset>
        <legend>Teams</legend>
        <label className="checkbox-label">
          <input
            type="checkbox"
            checked={!!teams}
            onChange={(e) => onChange({ winPatterns, teams: e.target.checked ? DEFAULT_TEAMS : null })}
          />
          Play in teams
        </label>
        {teams && (
          <>
            <label htmlFor={`${idPrefix}-team-mode`}>Scoring</label>
            <select
              id={`${idPrefix}-team-mode`}
              value={teams.mode}
              onChange={(e) => updateTeams({ mode: e.target.value })}
            >
              <option value="shared">Shared team board</option>
              <option value="combined">Own boards, team total</option>
            </select>
            <p className="hint">
              {teams.mode === 'shared'
                ? 'Teammates share their board and wager picks. Each team bingo counts once.'
                : "Players keep their own boards and wagers. The team's bingos are the sum of its players' bingos."}
            </p>
            <label htmlFor={`${idPrefix}-team-count`}>Number of teams</label>
            <select
              id={`${idPrefix}-team-count`}
              value={teams.count}
              onChange={(e) => updateTeams({ count: Number(e.target.value) })}
            >
              {Array.from({ length: MAX_TEAMS - MIN_TEAMS + 1 }, (_, offset) => MIN_TEAMS + offset).map((count) => (
                <option key={count} value={count}>
                  {count}
                </option>
              ))}
            </select>
            <label htmlFor={`${idPrefix}-team-assignment`}>Team assignment</label>
            <select
              id={`${idPrefix}-team-assignment`}
              value={teams.assignment}
              onChange={(e) => updateTeams({ assignment: e.target.value })}
            >
              <option value="random">Random &amp; balanced</option>
              <option value="host">Host assigns</option>
            </select>
            <p className="hint">
              {teams.assignment === 'random'
                ? 'Players can switch teams in the lobby. The host can move anyone.'
                : 'The host picks each player’s team.'}
            </p>
          </>
        )}
      </fieldset>
    </div>
  );
}
