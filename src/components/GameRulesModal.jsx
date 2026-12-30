import { useState } from 'react';
import GameRulesFields from './GameRulesFields.jsx';
import ModalShell from './ModalShell.jsx';
import { sanitizeWinPatterns } from '../utils/bingoLines.js';
import { describeRules, sanitizeTeams } from '../utils/teams.js';

export default function GameRulesModal({ winPatterns, teams, started, busy = false, onConfirm, onCancel }) {
  const [rules, setRules] = useState(() => ({
    winPatterns: sanitizeWinPatterns(winPatterns),
    teams: sanitizeTeams(teams),
  }));
  const unchanged = describeRules(rules) === describeRules({ winPatterns, teams });
  const current = sanitizeTeams(teams);
  const reshuffles =
    started && rules.teams?.mode === 'shared' && (current?.mode !== 'shared' || current.count !== rules.teams.count);

  return (
    <ModalShell onClose={onCancel}>
      <div className="modal-content">
        <h3>Win patterns &amp; teams</h3>
        {started && <p className="hint">The game has started, so everyone votes on this change.</p>}
        <GameRulesFields idPrefix="rules-modal" {...rules} onChange={setRules} />
        {reshuffles && (
          <p className="hint">
            Switching to shared boards or changing the team count deals fresh team boards. Tropes already accepted stay
            marked; wagers are cleared so teammates can choose again.
          </p>
        )}
        {started && busy && <p className="hint">Finish the current vote first.</p>}
        <div className="claim-vote-buttons cancel-claim-btn">
          <button className="btn primary" disabled={unchanged || (started && busy)} onClick={() => onConfirm(rules)}>
            {started ? 'Propose to players' : 'Apply'}
          </button>
          <button className="btn" onClick={onCancel}>
            Cancel
          </button>
        </div>
      </div>
    </ModalShell>
  );
}
