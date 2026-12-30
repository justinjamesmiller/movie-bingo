import { useRef, useState } from 'react';
import ModalShell from './ModalShell.jsx';
import { takeRecommendationPart } from '../utils/tropeRecommendations.js';

export default function TropeRecommendationModal({ onSubmit, onClose }) {
  const [text, setText] = useState('');
  const [email, setEmail] = useState('');
  const [sending, setSending] = useState(false);
  const [sentParts, setSentParts] = useState(0);
  const [error, setError] = useState('');
  const [complete, setComplete] = useState(false);
  const submissionId = useRef(crypto.randomUUID());

  function close() {
    if (!sending) onClose();
  }

  async function submit(event) {
    event.preventDefault();
    if (sending || !text.trim()) return;
    setSending(true);
    setError('');
    setComplete(false);
    let remaining = text.trim();
    let partNumber = sentParts + 1;
    try {
      while (remaining) {
        const part = takeRecommendationPart(remaining);
        await onSubmit(part, email.trim(), submissionId.current, partNumber);
        remaining = remaining.slice(part.length).trimStart();
        setText(remaining);
        setSentParts(partNumber);
        partNumber += 1;
      }
      setComplete(true);
    } catch (failure) {
      setError(failure.message || 'Could not send your recommendations. Your unsent text is still here.');
    } finally {
      setSending(false);
    }
  }

  return (
    <ModalShell onClose={close}>
      <div className="modal-content">
        <h3>Recommend Permanent Tropes</h3>
        <p className="hint">
          Suggest as many tropes as you like for the permanent library. Trope names alone are enough. Optionally include
          genre(s), subgenre(s), an explanation, and an example, in whatever format works for you.
        </p>
        <p className="hint">
          For example: &quot;These are horror tropes: weird sound, person disappears...&quot; or &quot;Weird sound
          (horror/slasher or general horror): an unexplained noise; example: footsteps in an empty hallway.&quot;
        </p>
        <form className="trope-recommendation-form" onSubmit={submit}>
          <label htmlFor="trope-recommendations">Your trope recommendations</label>
          <textarea
            id="trope-recommendations"
            rows={8}
            autoFocus
            required
            disabled={sending}
            value={text}
            onChange={(event) => {
              setText(event.target.value);
              setComplete(false);
            }}
          />
          <label htmlFor="trope-recommendation-email">Reply email (optional)</label>
          <input
            id="trope-recommendation-email"
            type="email"
            autoComplete="email"
            maxLength={254}
            disabled={sending}
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
          <p className="hint">
            Your recommendations, player name, game code, and optional email are sent to the maintainer through Discord,
            not to other players. These are requests for review, not additions to the current game.
          </p>
          {sending && <p role="status">Sending part {sentParts + 1}...</p>}
          {complete && <p role="status">Recommendations sent for review. Thank you!</p>}
          {error && (
            <p role="alert">
              {error} {sentParts > 0 && `${sentParts} part(s) sent successfully. `}
              Unsent text is kept above; you can retry it.
            </p>
          )}
          <div className="claim-vote-buttons cancel-claim-btn">
            <button className="btn agree" type="submit" disabled={sending || !text.trim()}>
              Send recommendations
            </button>
            <button className="btn" type="button" disabled={sending} onClick={close}>
              Close
            </button>
          </div>
        </form>
      </div>
    </ModalShell>
  );
}
