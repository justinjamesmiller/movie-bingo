function snapshot(state, playerId) {
  const player = state?.players?.[playerId];
  if (!player) return null;
  return {
    code: state.code,
    playerId,
    revision: state.serverRevision ?? state.rev,
    history: (state.claimHistory || []).map((entry) => ({
      ...entry,
      voterIds: entry.voterIds && [...entry.voterIds],
      participantIds: entry.participantIds && [...entry.participantIds],
    })),
    activity: (state.activityLog || []).map((entry) => ({ ...entry })),
    board: [...player.board],
    marks: player.marked.map((index) => player.board[index]),
  };
}

export class GameCatchUpTracker {
  constructor(state = null, playerId = null) {
    this.previous = snapshot(state, playerId);
    this.latest = this.previous;
    this.connected = true;
    this.reconnecting = !!this.previous;
  }

  setConnected(connected) {
    if (!connected) this.reconnecting = !!this.previous;
    const returning = connected && !this.connected;
    this.connected = connected;
    if (returning && this.latest !== this.previous) return this.consume();
    return null;
  }

  update(state, playerId) {
    this.latest = snapshot(state, playerId);
    if (!this.latest) return null;
    if (!this.connected) return null;
    return this.consume();
  }

  reset() {
    this.previous = null;
    this.latest = null;
    this.reconnecting = false;
  }

  consume() {
    const previous = this.previous;
    const current = this.latest;
    if (!current) return null;
    const reconnected = this.reconnecting;
    if (!previous || previous.code !== current.code || previous.playerId !== current.playerId) {
      this.previous = current;
      this.reconnecting = false;
      return null;
    }
    const historyIds = new Set(previous.history.map((entry) => entry.id));
    const activityIds = new Set(previous.activity.map((entry) => entry.id));
    const votes = current.history
      .filter((entry) => !historyIds.has(entry.id))
      .map((entry) => ({
        ...entry,
        missed:
          Array.isArray(entry.voterIds) &&
          !entry.voterIds.includes(current.playerId) &&
          (!entry.participantIds || entry.participantIds.includes(current.playerId)),
      }))
      .filter((entry) => reconnected || entry.missed);
    const activity = reconnected ? current.activity.filter((entry) => !activityIds.has(entry.id)) : [];
    const addedMarks = current.marks.filter((text) => !previous.marks.includes(text));
    const removedMarks = previous.marks.filter((text) => !current.marks.includes(text));
    const boardChanged = current.board.some((text, index) => text !== previous.board[index]);
    if (
      reconnected &&
      current.revision === previous.revision &&
      votes.length === 0 &&
      activity.length === 0 &&
      addedMarks.length === 0 &&
      removedMarks.length === 0 &&
      !boardChanged
    )
      return null;
    this.previous = current;
    this.reconnecting = false;
    if (!reconnected && votes.length === 0) return null;
    if (
      votes.length === 0 &&
      activity.length === 0 &&
      addedMarks.length === 0 &&
      removedMarks.length === 0 &&
      !boardChanged
    )
      return null;
    return {
      reconnected,
      votes,
      activity,
      addedMarks: boardChanged ? [] : addedMarks,
      removedMarks: boardChanged ? [] : removedMarks,
      boardChanged,
      historyLimited:
        reconnected &&
        ((current.history.length === 100 && !current.history.some((entry) => historyIds.has(entry.id))) ||
          (current.activity.length === 30 && !current.activity.some((entry) => activityIds.has(entry.id)))),
    };
  }
}

export function mergeCatchUp(previous, next) {
  if (!next) return previous;
  if (!previous) return next;
  const mergeEntries = (left, right, limit) =>
    [...new Map([...left, ...right].map((entry) => [entry.id, entry])).values()].slice(-limit);
  return {
    reconnected: previous.reconnected || next.reconnected,
    votes: mergeEntries(previous.votes, next.votes, 100),
    activity: mergeEntries(previous.activity, next.activity, 30),
    addedMarks: next.boardChanged
      ? []
      : [
          ...new Set([...previous.addedMarks.filter((text) => !next.removedMarks.includes(text)), ...next.addedMarks]),
        ].slice(-100),
    removedMarks: next.boardChanged
      ? []
      : [
          ...new Set([
            ...previous.removedMarks.filter((text) => !next.addedMarks.includes(text)),
            ...next.removedMarks,
          ]),
        ].slice(-100),
    boardChanged: previous.boardChanged || next.boardChanged,
    historyLimited: previous.historyLimited || next.historyLimited,
  };
}
