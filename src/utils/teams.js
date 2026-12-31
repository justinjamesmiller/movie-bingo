import { WIN_PATTERN_OPTIONS, sanitizeWinPatterns } from './bingoLines.js';

export const TEAM_INFO = [
  { name: 'Red Team', emoji: '🔴' },
  { name: 'Blue Team', emoji: '🔵' },
  { name: 'Green Team', emoji: '🟢' },
  { name: 'Gold Team', emoji: '🟡' },
  { name: 'Purple Team', emoji: '🟣' },
];

export const MIN_TEAMS = 2;
export const MAX_TEAMS = TEAM_INFO.length;
export const MAX_TEAM_NAME_LENGTH = 24;

export function sanitizeTeamName(name) {
  return typeof name === 'string' ? name.replace(/\s+/g, ' ').trim().slice(0, MAX_TEAM_NAME_LENGTH).trim() : '';
}

export function getTeamName(teamNames, team) {
  return teamNames?.[team] || TEAM_INFO[team].name;
}

export function sanitizeTeams(teams) {
  if (!teams || typeof teams !== 'object') return null;
  const count = Number.isInteger(teams.count) ? Math.min(MAX_TEAMS, Math.max(MIN_TEAMS, teams.count)) : MIN_TEAMS;
  return {
    mode: teams.mode === 'combined' ? 'combined' : 'shared',
    assignment: teams.assignment === 'host' ? 'host' : 'random',
    count,
  };
}

export function describeRules({ winPatterns, teams }) {
  const patterns = sanitizeWinPatterns(winPatterns)
    .map((id) => WIN_PATTERN_OPTIONS.find((option) => option.id === id).short)
    .join(', ');
  const config = sanitizeTeams(teams);
  const teamText = config
    ? `${config.count} teams, ${config.mode === 'shared' ? 'shared team boards' : 'combined scores'}, ${
        config.assignment === 'host' ? 'host-assigned' : 'random'
      }`
    : 'no teams';
  return `Win patterns: ${patterns} · Teams: ${teamText}`;
}

export function teamMembers(state, team) {
  return state.seatOrder.map((id) => state.players[id]).filter((player) => player && player.team === team);
}

function smallestTeam(state, playerId) {
  const sizes = Array.from({ length: state.teams.count }, (_, team) => ({
    team,
    size: teamMembers(state, team).filter((player) => player.id !== playerId).length,
  }));
  return sizes.sort((left, right) => left.size - right.size || left.team - right.team)[0].team;
}

// Teammates sharing a board hold identical copies, so marking by trope text keeps them in step.
export function syncTeamBoard(state, sourceId) {
  const source = state.players[sourceId];
  if (state.teams?.mode !== 'shared' || !source || !Number.isInteger(source.team)) return [];
  const teammates = teamMembers(state, source.team).filter((player) => player.id !== sourceId);
  for (const player of teammates) {
    const changed =
      player.wagered.length !== source.wagered.length ||
      player.wagered.some((index, position) => index !== source.wagered[position]);
    player.board = [...source.board];
    player.marked = [...source.marked];
    player.wagered = [...source.wagered];
    if (!state.started && changed) player.ready = false;
  }
  return teammates.map((player) => player.id);
}

function dealBoard(state, player, { buildPlayerBoard, markAlreadyAcceptedTropes, centerIndex }) {
  player.board = buildPlayerBoard(state.tropePool, state.freeSpace);
  player.marked = state.freeSpace ? [centerIndex] : [];
  markAlreadyAcceptedTropes(player.board, player.marked, state.acceptedTropes);
  player.wagered = [];
  if (!state.started) player.ready = false;
}

function dealSharedTeamBoards(state, context) {
  for (let team = 0; team < state.teams.count; team++) {
    const [first] = teamMembers(state, team);
    if (!first) continue;
    dealBoard(state, first, context);
    syncTeamBoard(state, first.id);
  }
}

function assignTeams(state, shuffle) {
  const ids = state.teams.assignment === 'random' ? shuffle(state.seatOrder) : state.seatOrder;
  ids.forEach((id, position) => {
    state.players[id].team = position % state.teams.count;
  });
}

export function applyTeams(state, teams, context) {
  const previous = sanitizeTeams(state.teams);
  const next = sanitizeTeams(teams);
  state.teams = next;
  if (!next) {
    for (const player of Object.values(state.players)) delete player.team;
    return;
  }
  const reassign = !previous || previous.count !== next.count;
  if (reassign) assignTeams(state, context.shuffle);
  if (next.mode === 'shared' && (reassign || previous.mode !== 'shared')) dealSharedTeamBoards(state, context);
}

export function joinTeam(state, playerId, team, context) {
  if (!state.teams) return;
  const player = state.players[playerId];
  const previousTeam = player.team;
  player.team = team ?? smallestTeam(state, playerId);
  if (state.teams.mode !== 'shared') return;
  const teammate = teamMembers(state, player.team).find((entry) => entry.id !== playerId);
  if (teammate) {
    syncTeamBoard(state, teammate.id);
    if (!state.started) player.ready = false;
  } else if (Number.isInteger(previousTeam) && teamMembers(state, previousTeam).length > 0) {
    dealBoard(state, player, context);
  }
}

export function getTeamStandings(players, teams, bingoCounts, teamNames) {
  if (!teams) return [];
  return Array.from({ length: teams.count }, (_, team) => {
    const members = players.filter((player) => player.team === team);
    const scores = members.map((player) => bingoCounts[player.id] || 0);
    return {
      team,
      ...TEAM_INFO[team],
      name: getTeamName(teamNames, team),
      members,
      bingos: teams.mode === 'shared' ? Math.max(0, ...scores) : scores.reduce((total, score) => total + score, 0),
    };
  }).filter((entry) => entry.members.length > 0);
}
