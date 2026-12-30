import { useState } from 'react';
import ModalShell from './ModalShell.jsx';

export default function ReportProblemModal({ details, onSubmit, onClose }) {
  const [text, setText] = useState('');
  const [email, setEmail] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);
  // Captured on open so the preview is exactly what gets sent.
  const [attached] = useState(details);

  function close() {
    if (!sending) onClose();
  }

  async function submit(event) {
    event.preventDefault();
    if (sending || !text.trim()) return;
    setSending(true);
    setError('');
    try {
      await onSubmit(text.trim(), email.trim(), attached);
      setSent(true);
      setText('');
    } catch (failure) {
      setError(failure.message || 'Could not send your report.');
    } finally {
      setSending(false);
    }
  }

  return (
    <ModalShell onClose={close}>
      <div className="modal-content">
        <h3>Report a problem</h3>
        <form className="trope-recommendation-form" onSubmit={submit}>
          <label htmlFor="problem-description">What happened?</label>
          <textarea
            id="problem-description"
            rows={5}
            maxLength={1500}
            required
            disabled={sending}
            placeholder="For example: I kept seeing the reconnecting window after my phone locked."
            value={text}
            onChange={(event) => {
              setText(event.target.value);
              setSent(false);
            }}
          />
          <label htmlFor="problem-email">Reply email (optional)</label>
          <input
            id="problem-email"
            type="email"
            autoComplete="email"
            maxLength={254}
            disabled={sending}
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
          <p className="hint">
            Your description, optional reply email and the details below go to the maintainer through Discord, not to
            other players. Verified game-seat details may also be attached. Review Details included before sending.
            Failed delivery keeps your text for retry while this window stays open; closing it discards the draft.
          </p>
          <details className="problem-details">
            <summary>Details included</summary>
            <pre>{attached}</pre>
          </details>
          {sending && <p role="status">Sending...</p>}
          {sent && <p role="status">Report sent. Thank you!</p>}
          {error && <p role="alert">{error} Your text is kept above; you can retry.</p>}
          <div className="claim-vote-buttons cancel-claim-btn">
            <button className="btn agree" type="submit" disabled={sending || !text.trim()}>
              Send report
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
