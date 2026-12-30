import { useEffect, useRef, useState } from 'react';

export default function HostAccountPanel({ account, onResume, busy }) {
  const [email, setEmail] = useState('');
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');
  const [games, setGames] = useState([]);
  const [nextCursor, setNextCursor] = useState(null);
  const [loadingGames, setLoadingGames] = useState(false);
  const request = useRef(0);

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
    if (account.user) loadGames();
    else setLoadingGames(false);
    return () => {
      request.current += 1;
    };
  }, [account.user?.id, account.listGames]);

  async function sendLink(event) {
    event.preventDefault();
    setSending(true);
    setError('');
    setSent(false);
    try {
      await account.requestLink(email);
      setSent(true);
    } catch (failure) {
      setError(failure.message || 'Could not send a sign-in link.');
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
        <form onSubmit={sendLink}>
          <p className="hint">
            Optionally sign up or sign in with an email link for account-based recovery. Guests can host with or without
            a recovery password, and players can join by code without accounts. When enabled, human verification is
            required before sending a link.
          </p>
          <label htmlFor="host-account-email">Host account email</label>
          <input
            id="host-account-email"
            type="email"
            autoComplete="email"
            maxLength={254}
            required
            value={email}
            onChange={(event) => {
              setEmail(event.target.value);
              setSent(false);
            }}
          />
          <button className="btn primary" disabled={busy || sending || !email.trim()} type="submit">
            {sending ? 'Sending...' : 'Email me a sign-in link'}
          </button>
          {sent && (
            <p role="status">
              If this address can sign in, a link has been sent. Check your inbox and spam folder. You can request
              another link if it expires. Open it in the same browser and profile to reuse any host verification.
              Another browser or device may require verification again before hosting.
            </p>
          )}
        </form>
      )}
      {(error || account.error) && <p role="alert">{error || account.error}</p>}
    </section>
  );
}
