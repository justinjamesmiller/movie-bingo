import { getCompletedLines } from './bingoLines.js';

export function getBingoBaseline(state) {
  const players = Object.entries(state.players);
  return {
    code: state.code,
    rulesKey: JSON.stringify([state.winPatterns, state.teams, state.marathon?.watches?.length || 0]),
    counts: Object.fromEntries(
      players.map(([id, player]) => [id, getCompletedLines(player.marked, state.winPatterns).length]),
    ),
    teams: Object.fromEntries(players.map(([id, player]) => [id, player.team])),
  };
}

// A changed board assignment is not a new bingo, so only compare players who stayed on the same team.
export function findNewBingo(previous, next, state, myId) {
  if (!previous || previous.code !== next.code || previous.rulesKey !== next.rulesKey) return null;
  const completions = state.seatOrder
    .filter((id) => previous.teams[id] === next.teams[id] && next.counts[id] > previous.counts[id])
    .map((playerId) => ({ playerId, player: state.players[playerId], count: next.counts[playerId] }));
  return completions.find((completion) => completion.playerId === myId) || completions[0] || null;
}
