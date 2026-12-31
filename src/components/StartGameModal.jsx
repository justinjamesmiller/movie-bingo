import ModalShell from './ModalShell.jsx';

export default function StartGameModal({ players, myId, wagerCount, maxWagers, onConfirm, onCancel }) {
  const others = players.filter((player) => player.id !== myId);
  const disconnected = others.filter((player) => !player.connected);
  const notReady = others.filter((player) => player.connected && !player.ready);
  const names = (list) => list.map((player) => player.name).join(', ');

  return (
    <ModalShell onClose={onCancel}>
      <div className="modal-content">
        <h3>Ready to start the game?</h3>
        {others.length ? (
          <>
            <p>
              Have all expected players joined? {players.length} are here, including you: {names(others)} and you.
            </p>
            {notReady.length > 0 && <p className="ratio-warning">Not ready yet: {names(notReady)}</p>}
            {disconnected.length > 0 && <p className="ratio-warning">Disconnected: {names(disconnected)}</p>}
          </>
        ) : (
          <p>You&apos;re the only player. Are you expecting anyone else to join first?</p>
        )}
        <ul className="hint">
          <li>
            Wagers lock when the game starts. You&apos;ve picked {wagerCount} of {maxWagers}.
          </li>
          <li>Anyone who joins after this needs a host&apos;s approval.</li>
          <li>Changing win patterns or teams later needs a player vote.</li>
        </ul>
        <div className="claim-vote-buttons cancel-claim-btn">
          <button className="btn agree" onClick={onConfirm}>
            Yes, start the game
          </button>
          <button className="btn" onClick={onCancel}>
            Not yet
          </button>
        </div>
      </div>
    </ModalShell>
  );
}
