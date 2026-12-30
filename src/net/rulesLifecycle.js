import { sanitizeWinPatterns } from '../utils/bingoLines.js';
import { TEAM_INFO, applyTeams, describeRules, joinTeam, sanitizeTeams } from '../utils/teams.js';
import { formatPlayerName } from '../utils/playerName.js';

export function applyRules(state, rules, context) {
  state.winPatterns = sanitizeWinPatterns(rules?.winPatterns);
  applyTeams(state, rules?.teams, context);
}

export class RulesLifecycle {
  constructor(client, teamContext) {
    this.client = client;
    this.teamContext = teamContext;
  }

  handleAction(playerId, action) {
    if (action.t === 'updateRules') {
      this.updateRules(playerId, action);
      return true;
    }
    if (action.t === 'setTeam') {
      this.setTeam(playerId, action.targetId, action.team);
      return true;
    }
    return false;
  }

  updateRules(playerId, action) {
    const client = this.client;
    const state = client.state;
    if (!client._isActiveHostId(playerId) || state.gameOver || state.pendingBoardRecovery) return;
    const rules = { winPatterns: sanitizeWinPatterns(action.winPatterns), teams: sanitizeTeams(action.teams) };
    if (describeRules(rules) === describeRules(state)) return;
    if (state.started) {
      if (state.pendingClaim || state.pendingReplacement) return;
      client._startClaim(playerId, describeRules(rules), 'rules', { rules });
      return;
    }
    applyRules(state, rules, this.teamContext);
    client._logActivity(`⚙️ The host updated the rules. ${describeRules(state)}.`);
    this.publishState();
  }

  setTeam(playerId, targetId, team) {
    const client = this.client;
    const state = client.state;
    const target = Object.hasOwn(state.players, targetId) ? state.players[targetId] : null;
    const isHost = client._isActiveHostId(playerId);
    const selfSwitch = playerId === targetId && !state.started && state.teams?.assignment === 'random';
    if (
      !state.teams ||
      !target ||
      !Number.isInteger(team) ||
      team < 0 ||
      team >= state.teams.count ||
      team === target.team ||
      (!isHost && !selfSwitch) ||
      state.gameOver ||
      state.pendingBoardRecovery ||
      // Wager and board votes refer to board positions, so boards must not move under them.
      ['wagerChange', 'reroll'].includes(state.pendingClaim?.kind)
    )
      return;
    joinTeam(state, targetId, team, this.teamContext);
    client._logActivity(`👥 ${formatPlayerName(target)} joined ${TEAM_INFO[team].name}.`);
    this.publishState();
  }

  publishState() {
    this.client._emitState();
    this.client._send({ t: 'state', state: this.client.state });
  }
}
