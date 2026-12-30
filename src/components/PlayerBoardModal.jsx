import { useState } from 'react';
import { getCompletedLineCells, getCompletedLines } from '../utils/bingoLines.js';
import { formatPlayerName } from '../utils/playerName.js';
import BingoBoard from './BingoBoard.jsx';
import ModalShell from './ModalShell.jsx';

export default function PlayerBoardModal({
  players,
  initialPlayerId,
  calls = {},
  callStats = {},
  callersByText,
  successfulCallersByText,
  freeSpace,
  listView,
  showStateLabels,
  winPatterns,
  onClose,
}) {
  const [selectedId, setSelectedId] = useState(initialPlayerId);
  const selected = players.find((player) => player.id === selectedId);
  const player = selected || players[0];
  if (!player) return null;
  const position = players.findIndex((candidate) => candidate.id === player.id);
  const calledText = calls[player.id];
  const calledIndexes = calledText ? [player.board.indexOf(calledText)].filter((index) => index !== -1) : [];
  const bingos = getCompletedLines(player.marked, winPatterns).length;
  const wagerHits = player.wagered.filter((index) => player.marked.includes(index)).length;
  const stats = callStats[player.id];

  function navigate(offset) {
    setSelectedId(players[(position + offset + players.length) % players.length].id);
  }

  return (
    <ModalShell onClose={onClose}>
      <div className="modal-content player-board-modal" role="dialog" aria-modal="true" aria-label="Player boards">
        <h3>{formatPlayerName(player)}'s board</h3>
        {!selected && <p className="hint">That player left the game. Showing {formatPlayerName(player)}'s board.</p>}
        {!player.connected && <p className="hint">This player is disconnected. Their saved board is shown.</p>}
        <label htmlFor="view-player-board">Player</label>
        <select id="view-player-board" value={player.id} onChange={(event) => setSelectedId(event.target.value)}>
          {players.map((candidate) => (
            <option key={candidate.id} value={candidate.id}>
              {formatPlayerName(candidate)}
              {candidate.connected ? '' : ' (disconnected)'}
            </option>
          ))}
        </select>
        <p className="hint">
          {player.marked.length} marked · {bingos} bingo{bingos === 1 ? '' : 's'} · {wagerHits}/{player.wagered.length}{' '}
          wager hits
          {stats?.made > 0 && ` · ${stats.correct || 0}/${stats.made} correct calls`}
        </p>
        {calledText && <p className="hint">Current call: {calledText}</p>}
        <div className="player-board-browser">
          <button
            type="button"
            className="btn board-nav"
            aria-label="Previous player board"
            disabled={players.length < 2}
            onClick={() => navigate(-1)}
          >
            &larr;
          </button>
          <BingoBoard
            key={player.id}
            board={player.board}
            wagered={player.wagered}
            marked={player.marked}
            calledIndexes={calledIndexes}
            callersByText={callersByText}
            successfulCallersByText={successfulCallersByText}
            freeSpace={freeSpace}
            listView={listView}
            showStateLabels={showStateLabels}
            highlightedCells={getCompletedLineCells(player.marked, winPatterns)}
            readOnly
          />
          <button
            type="button"
            className="btn board-nav"
            aria-label="Next player board"
            disabled={players.length < 2}
            onClick={() => navigate(1)}
          >
            &rarr;
          </button>
        </div>
        <p className="hint">
          Read-only: accepted marks, wagers, calls, successful calls, and completed bingo lines are shown.
        </p>
        <button type="button" className="btn modal-footer" onClick={onClose}>
          Close
        </button>
      </div>
    </ModalShell>
  );
}
