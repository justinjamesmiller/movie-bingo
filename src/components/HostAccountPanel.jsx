import { useEffect, useRef, useState } from 'react';
import ConfirmModal from './ConfirmModal.jsx';

export default function HostAccountPanel({ account, onResume, onDeleted, busy }) {
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');
  const [games, setGames] = useState([]);
  const [nextCursor, setNextCursor] = useState(null);
  const [loadingGames, setLoadingGames] = useState(false);
  const request = useRef(0);
  const emailInput = useRef(null);

  async function loadGames(cursor) {
    const id = ++request.current;
    setLoadingGames(true);
    setError('');
    try {
      const result = await account.listGames(cursor);
      if (request.current !== id) return;
      setGames((previous) => (cursor ? [...previous, ...result.games] : result.games));
      setNextCursor(result.nextCursor);
    } catch (failure) {
      if (request.current === id) setError(failure.message || 'Could not load your games.');
    } finally {
      if (request.current === id) setLoadingGames(false);
    }
  }

  useEffect(() => {
    setGames([]);
    setNextCursor(null);
    setError('');
    setSent(false);
    setCode('');
    setDeleteTarget(null);
    if (account.user) loadGames();
    else setLoadingGames(false);
    return () => {
      request.current += 1;
    };
  }, [account.user?.id, account.listGames]);

  async function sendLink(event) {
    event.preventDefault();
    if (busy || sending) return;
    setSending(true);
    setError('');
    setSent(false);
    try {
      await account.requestLink(email);
      setCode('');
      setSent(true);
    } catch (failure) {
      setError(failure.message || 'Could not send a sign-in email.');
    } finally {
      setSending(false);
    }
  }

  async function verifyCode(event) {
    event.preventDefault();
    if (busy || sending || !emailInput.current.reportValidity()) return;
    setSending(true);
    setError('');
    try {
      await account.verifyCode(email, code);
      setCode('');
      setSent(false);
    } catch (failure) {
      setError(failure.message || 'Could not verify your sign-in code. Request a new email and try again.');
    } finally {
      setSending(false);
    }
  }

  async function deleteGame() {
    const target = deleteTarget;
    setDeleteTarget(null);
    setSending(true);
    setError('');
    try {
      await account.deleteGame(target);
      setGames((previous) => previous.filter((game) => game.code !== target));
      onDeleted?.(target);
    } catch (failure) {
      setError(failure.message || 'Could not delete that game.');
    } finally {
      setSending(false);
    }
  }

  async function signOut() {
    setSending(true);
    setError('');
    try {
      await account.signOut();
    } catch (failure) {
      setError(failure.message || 'Could not sign out.');
    } finally {
      setSending(false);
    }
  }

  return (
    <section className="card" aria-label="Host account">
      <h2>Host Account</h2>
      {account.loading ? (
        <p role="status">Checking sign-in...</p>
      ) : account.user ? (
        <>
          <p>Signed in as {account.user.email}</p>
          <p className="hint">Your account restores your host seat. No game recovery password is needed.</p>
          <button className="btn" disabled={busy || sending} onClick={signOut}>
            Sign out
          </button>
          <h3>Your games</h3>
          {loadingGames && <p role="status">Loading your games...</p>}
          {!loadingGames && !games.length && !error && <p className="hint">No unexpired hosted games.</p>}
          <ul className="help-list">
            {games.map((game) => (
              <li key={game.code}>
                <strong>{game.code}</strong>
                {game.movie ? ` - ${game.movie}` : ` - ${game.name}'s game`}
                <p className="hint">
                  {game.gameOver ? 'Finished watch' : game.started ? 'In progress' : 'Not started'}
                </p>
                <button className="btn" disabled={busy || sending} onClick={() => onResume(game.code)}>
                  Resume {game.code}
                </button>{' '}
                <button className="btn disagree" disabled={busy || sending} onClick={() => setDeleteTarget(game.code)}>
                  Delete {game.code}
                </button>
              </li>
            ))}
          </ul>
          <button className="btn" disabled={busy || sending || loadingGames} onClick={() => loadGames()}>
            Refresh games
          </button>
          {nextCursor && (
            <button className="btn" disabled={busy || sending || loadingGames} onClick={() => loadGames(nextCursor)}>
              More games
            </button>
          )}
        </>
      ) : (
        <>
          <form onSubmit={sendLink}>
            <p className="hint">
              Optionally sign up or sign in with an email link or code for account-based recovery. Guests can host with
              or without a recovery password, and players can join by code without accounts. When enabled, human
              verification is required before sending a sign-in email.
            </p>
            <label htmlFor="host-account-email">Host account email</label>
            <input
              id="host-account-email"
              ref={emailInput}
              type="email"
              autoComplete="email"
              maxLength={254}
              required
              disabled={busy || sending}
              value={email}
              onChange={(event) => {
                setEmail(event.target.value);
                setSent(false);
                setCode('');
              }}
            />
            <button className="btn primary" disabled={busy || sending || !email.trim()} type="submit">
              {sending ? 'Please wait...' : 'Email me a sign-in link or code'}
            </button>
            {sent && (
              <p role="status">
                If this address can sign in, an email has been sent. Check your inbox and spam folder. Click the link or
                enter its six-digit code below. In an installed Home Screen app, return here and enter the code to sign
                in inside the app. Another browser or device may require verification again before hosting.
              </p>
            )}
          </form>
          <form onSubmit={verifyCode}>
            <p className="hint">
              Already have an email? Use the same email address above and its code below, even after reopening this
              page. The link and code are one-time alternatives; use the latest email. If either expires, request a new
              email.
            </p>
            <label htmlFor="host-account-code">Email sign-in code</label>
            <input
              id="host-account-code"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={12}
              pattern="[0-9]{6}"
              title="Enter the six-digit code from your email."
              required
              disabled={busy || sending}
              value={code}
              onChange={(event) => setCode(event.target.value.replace(/\s/g, ''))}
            />
            <button
              className="btn primary"
              disabled={busy || sending || !email.trim() || !/^\d{6}$/.test(code)}
              type="submit"
            >
              Sign in with code
            </button>
          </form>
        </>
      )}
      {(error || account.error) && <p role="alert">{error || account.error}</p>}
      {deleteTarget && (
        <ConfirmModal
          title={`Delete game ${deleteTarget}?`}
          message="This permanently removes the game for everyone. It can't be undone."
          confirmLabel="🗑️ Delete Game"
          onConfirm={deleteGame}
          onCancel={() => setDeleteTarget(null)}
        />
      )}
    </section>
  );
}
