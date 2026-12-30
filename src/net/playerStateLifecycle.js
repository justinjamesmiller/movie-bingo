import { syncTeamBoard } from '../utils/teams.js';

export class PlayerStateLifecycle {
  constructor(client, { centerIndex, maxWagers }) {
    this.client = client;
    this.centerIndex = centerIndex;
    this.maxWagers = maxWagers;
  }

  handleAction(playerId, action, player) {
    const client = this.client;
    const state = client.state;
    if (action.t === 'setReady') {
      if (state.started || typeof action.ready !== 'boolean') return true;
      player.ready = action.ready;
      client._emitState();
      client._send({ t: 'state', state });
      return true;
    }
    if (action.t === 'recordTropeView') {
      if (state.gameOver || typeof action.text !== 'string' || !state.tropePool.includes(action.text)) return true;
      const stats = client._superlativeStats(playerId);
      stats.views += 1;
      if (!stats.viewedTropes.includes(action.text)) stats.viewedTropes.push(action.text);
      client._emitState();
      client._send({ t: 'state', state });
      return true;
    }

    if (action.t === 'setWager') {
      if (state.started) return true;
      if (
        action.board &&
        (!Array.isArray(action.board) ||
          action.board.length !== player.board.length ||
          action.board.some((text, index) => text !== player.board[index]))
      ) {
        const message = 'Your board changed. Review it before choosing your wagers again.';
        if (playerId === client.myId) client.onEvent({ type: 'proposalRejected', message });
        client._send({ t: 'proposalRejected', to: playerId, message });
        return true;
      }
      const indices = Array.isArray(action.indices)
        ? action.indices.filter(
            (index) =>
              Number.isInteger(index) && index >= 0 && index < 25 && !(state.freeSpace && index === this.centerIndex),
          )
        : [];
      const wagers = Array.from(new Set(indices)).slice(0, this.maxWagers);
      if (
        wagers.length !== player.wagered.length ||
        wagers.some((index, position) => index !== player.wagered[position])
      ) {
        player.ready = false;
      }
      player.wagered = wagers;
      syncTeamBoard(state, playerId);
      client._emitState();
      client._send({ t: 'state', state: client.state });
      return true;
    }

    return false;
  }
}
