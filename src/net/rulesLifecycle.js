import { sanitizeWinPatterns } from '../utils/bingoLines.js';
import { applyTeams, describeRules, getTeamName, joinTeam, sanitizeTeamName, sanitizeTeams } from '../utils/teams.js';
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
    if (action.t === 'renameTeam') {
      this.renameTeam(playerId, action.team, action.name);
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
    if (
      !client._isActiveHostId(playerId) ||
      !state.teams ||
      !target ||
      !Number.isInteger(team) ||
      team < 0 ||
      team >= state.teams.count ||
      team === target.team ||
      state.gameOver ||
      state.pendingBoardRecovery ||
      // Wager and board votes refer to board positions, so boards must not move under them.
      ['wagerChange', 'reroll'].includes(state.pendingClaim?.kind)
    )
      return;
    joinTeam(state, targetId, team, this.teamContext);
    client._logActivity(`👥 ${formatPlayerName(target)} joined ${getTeamName(state.teamNames, team)}.`);
    this.publishState();
  }

  renameTeam(playerId, team, name) {
    const client = this.client;
    const state = client.state;
    const player = Object.hasOwn(state.players, playerId) ? state.players[playerId] : null;
    if (
      !state.teams ||
      !player ||
      !Number.isInteger(team) ||
      team < 0 ||
      team >= state.teams.count ||
      (player.team !== team && !client._isActiveHostId(playerId)) ||
      state.gameOver
    )
      return;
    const previous = getTeamName(state.teamNames, team);
    const teamNames = { ...state.teamNames };
    const next = sanitizeTeamName(name);
    if (next) teamNames[team] = next;
    else delete teamNames[team];
    if (getTeamName(teamNames, team) === previous) return;
    state.teamNames = teamNames;
    client._logActivity(`✏️ ${formatPlayerName(player)} renamed ${previous} to ${getTeamName(state.teamNames, team)}.`);
    this.publishState();
  }

  publishState() {
    this.client._emitState();
    this.client._send({ t: 'state', state: this.client.state });
  }
}
