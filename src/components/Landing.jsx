import { lazy, Suspense, useEffect, useState } from 'react';
import { GENRES, DEFAULT_GENERAL_PERCENT, DEFAULT_TOTAL_TROPES } from '../data/tropeSettings.js';
import MovieLookup from './MovieLookup.jsx';
import GenreSubgenrePicker from './GenreSubgenrePicker.jsx';
import GeneralPercentSliders from './GeneralPercentSliders.jsx';
import CustomTropesEditor from './CustomTropesEditor.jsx';
import { balancedRatios } from '../utils/ratios.js';
import { formatPlayerName } from '../utils/playerName.js';
import ModalShell from './ModalShell.jsx';
import ErrorModal from './ErrorModal.jsx';
import DifficultyPicker from './DifficultyPicker.jsx';
import GameRulesFields from './GameRulesFields.jsx';

const HostAccountPanel = lazy(() => import('./HostAccountPanel.jsx'));

export default function Landing({
  onPrepareGame,
  onHost,
  onJoin,
  error,
  onDismissError,
  busy,
  loadingMessage,
  onCancelLoading,
  savedSession,
  onRejoin,
  account,
  onResumeHostGame,
}) {
  const [hostName, setHostName] = useState('');
  const [hostRecoveryPassword, setHostRecoveryPassword] = useState('');
  const [hostGenres, setHostGenres] = useState([GENRES[0].id]);
  const [hostSubgenreSelections, setHostSubgenreSelections] = useState([]);
  const [hostFreeSpace, setHostFreeSpace] = useState(false);
  const [hostGeneralPercents, setHostGeneralPercents] = useState({ [GENRES[0].id]: DEFAULT_GENERAL_PERCENT });
  const [hostGenrePercents, setHostGenrePercents] = useState(() => balancedRatios([GENRES[0].id]));
  const [hostSubgenrePercents, setHostSubgenrePercents] = useState({});
  const [customRatios, setCustomRatios] = useState(false);
  const [showSubgenres, setShowSubgenres] = useState(false);
  const [advancedSetup, setAdvancedSetup] = useState(false);
  const [hostTotalTropes, setHostTotalTropes] = useState(DEFAULT_TOTAL_TROPES);
  const [hostCustomTropes, setHostCustomTropes] = useState([]);
  const [hostMovie, setHostMovie] = useState(null);
  const [hostRules, setHostRules] = useState({ winPatterns: ['lines'], teams: null });
  const [joinName, setJoinName] = useState('');
  const [hostRecoveryEnabled, setHostRecoveryEnabled] = useState(false);
  const [joinHostRecoveryPassword, setJoinHostRecoveryPassword] = useState('');
  const [joinCode, setJoinCode] = useState(() => {
    const fromUrl = new URLSearchParams(window.location.search).get('code');
    return fromUrl ? fromUrl.trim().toUpperCase().slice(0, 4) : '';
  });
  const [localError, setLocalError] = useState('');
  const [hostSetupIssues, setHostSetupIssues] = useState(null);
  const [modalHostName, setModalHostName] = useState('');
  const [joinSetupIssues, setJoinSetupIssues] = useState(null);
  const [modalJoinName, setModalJoinName] = useState('');
  const [modalJoinCode, setModalJoinCode] = useState('');

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  }, []);
  useEffect(() => {
    if (account?.user) setHostRecoveryPassword('');
  }, [account?.user?.id]);

  function ensurePercentsFor(genres) {
    setHostGeneralPercents((prev) => {
      const next = { ...prev };
      for (const g of genres) if (!(g in next)) next[g] = DEFAULT_GENERAL_PERCENT;
      return next;
    });
  }

  function handleMovieFound(genres, subgenreSelections) {
    const safeGenres = genres.length ? genres : [GENRES[0].id];
    setHostGenres(safeGenres);
    setHostSubgenreSelections(subgenreSelections || []);
    ensurePercentsFor(safeGenres);
    setHostGenrePercents(balancedRatios(safeGenres));
  }

  function handleGenreSubgenreChange(genres, selections) {
    setHostGenres(genres);
    setHostSubgenreSelections(selections);
    ensurePercentsFor(genres);
    setHostGenrePercents(balancedRatios(genres));
    setHostSubgenrePercents(() => {
      const next = {};
      for (const genre of genres) {
        const keys = ['general', ...selections.filter((s) => s.genre === genre).map((s) => s.subgenre)];
        next[genre] = balancedRatios(keys);
      }
      return next;
    });
  }

  function submitHost(name) {
    if (!account?.user && hostRecoveryPassword && hostRecoveryPassword.length < 2) {
      setLocalError('Use a host recovery password of at least 2 characters.');
      return;
    }
    const resolvedSubgenrePercents = { ...hostSubgenrePercents };
    for (const genre of hostGenres) {
      const keys = ['general', ...hostSubgenreSelections.filter((s) => s.genre === genre).map((s) => s.subgenre)];
      if (!resolvedSubgenrePercents[genre]) resolvedSubgenrePercents[genre] = balancedRatios(keys);
    }
    setLocalError('');
    onHost(
      name,
      hostGenres,
      hostSubgenreSelections,
      hostFreeSpace,
      hostGeneralPercents,
      hostTotalTropes,
      hostCustomTropes,
      hostGenrePercents,
      resolvedSubgenrePercents,
      hostMovie,
      account?.user ? '' : hostRecoveryPassword,
      hostRules,
    );
    setHostRecoveryPassword('');
  }

  function handleHostClick() {
    const name = hostName.trim();
    if (hostGenres.length === 0) {
      setHostSetupIssues({ missingName: false, missingGenres: true });
      return;
    }
    if (!name) {
      setModalHostName(hostName);
      setHostSetupIssues({ missingName: true, missingGenres: false });
      return;
    }
    submitHost(name);
  }

  function handleSaveModalName() {
    const name = modalHostName.trim();
    if (!name) return;
    setHostName(name);
    setHostSetupIssues(null);
    submitHost(name);
  }

  function handleJoinClick() {
    const name = joinName.trim();
    const normalizedCode = joinCode.trim().toUpperCase();
    const issues = { missingName: !name, missingCode: normalizedCode.length !== 4 };
    if (issues.missingName || issues.missingCode) {
      setModalJoinName(joinName);
      setModalJoinCode(joinCode);
      setJoinSetupIssues(issues);
      return;
    }
    setLocalError('');
    if (hostRecoveryEnabled && joinHostRecoveryPassword) onJoin(name, normalizedCode, joinHostRecoveryPassword);
    else onJoin(name, normalizedCode);
    setJoinHostRecoveryPassword('');
  }

  function handleSubmitJoinSetup() {
    const name = modalJoinName.trim();
    const code = modalJoinCode.trim().toUpperCase();
    if (!name || code.length !== 4) return;
    setJoinName(name);
    setJoinCode(code);
    setJoinSetupIssues(null);
    setLocalError('');
    if (hostRecoveryEnabled && joinHostRecoveryPassword) onJoin(name, code, joinHostRecoveryPassword);
    else onJoin(name, code);
    setJoinHostRecoveryPassword('');
  }

  return (
    <section className="screen-landing">
      {busy && loadingMessage && (
        <div className="landing-loader" role="status" aria-live="polite">
          <span className="loading-spinner" aria-hidden="true" />
          {loadingMessage}
          <button className="btn" onClick={onCancelLoading}>
            Cancel
          </button>
        </div>
      )}
      {savedSession && (
        <div className="card rejoin-card">
          <h2>Reconnect</h2>
          <p className="hint">
            You were previously in game <strong>{savedSession.code}</strong> as {formatPlayerName(savedSession)}. If you
            got disconnected (e.g. as the host), you can reconnect to the same seat.
          </p>
          <button className="btn primary" disabled={busy} onClick={onRejoin}>
            Reconnect to {savedSession.code}
          </button>
        </div>
      )}
      <div className="card">
        <h2>Join a Game</h2>
        <label htmlFor="join-name">Your name</label>
        <input
          id="join-name"
          type="text"
          maxLength={20}
          placeholder="e.g. Sidney"
          value={joinName}
          onFocus={onPrepareGame}
          onChange={(e) => setJoinName(e.target.value)}
        />
        <label htmlFor="join-code">Game code</label>
        <input
          id="join-code"
          type="text"
          maxLength={4}
          placeholder="ABCD"
          className="code-input"
          value={joinCode}
          onFocus={onPrepareGame}
          onChange={(e) => setJoinCode(e.target.value.toUpperCase().slice(0, 4))}
        />
        <button className="btn primary" disabled={busy} onClick={handleJoinClick}>
          Join Game
        </button>
        <label className="checkbox-label join-host-recovery-toggle" htmlFor="join-host-recovery-enabled">
          <input
            id="join-host-recovery-enabled"
            type="checkbox"
            checked={hostRecoveryEnabled}
            onChange={(event) => {
              setHostRecoveryEnabled(event.target.checked);
              if (!event.target.checked) setJoinHostRecoveryPassword('');
            }}
          />
          Are you a Host?
        </label>
        {hostRecoveryEnabled && (
          <>
            <label htmlFor="join-host-recovery-password">Host recovery password</label>
            <input
              id="join-host-recovery-password"
              type="password"
              autoComplete="current-password"
              maxLength={128}
              value={joinHostRecoveryPassword}
              onChange={(event) => setJoinHostRecoveryPassword(event.target.value)}
            />
          </>
        )}
      </div>
      <div className="card">
        <h2>Host a New Game</h2>
        <label htmlFor="host-name">Your name</label>
        <input
          id="host-name"
          type="text"
          maxLength={20}
          placeholder="e.g. Ashley"
          value={hostName}
          onFocus={onPrepareGame}
          onChange={(e) => setHostName(e.target.value)}
        />
        <button className="btn primary" disabled={busy || account?.loading} onClick={handleHostClick}>
          Host Game
        </button>
        <p className="hint">
          {account?.user
            ? 'Your host account recovers this game without a separate password.'
            : 'Host as a guest, or optionally sign in below for account-based game recovery.'}
        </p>
        <p className="hint">
          When enabled, Quick host verification is required before hosting or requesting a sign-in link. A valid
          verified session skips another challenge for up to 12 hours. Joining and reconnecting do not need it.
        </p>
        {!account?.user && (
          <>
            <label htmlFor="host-recovery-password">Host recovery password (optional)</label>
            <input
              id="host-recovery-password"
              type="password"
              autoComplete="new-password"
              maxLength={128}
              value={hostRecoveryPassword}
              onChange={(event) => setHostRecoveryPassword(event.target.value)}
            />
            <p className="hint">
              Guest hosting does not need email. Optionally use 2 to 128 characters to recover this host seat on another
              device.
            </p>
          </>
        )}
        <GenreSubgenrePicker
          genres={hostGenres}
          subgenreSelections={hostSubgenreSelections}
          onChange={handleGenreSubgenreChange}
          showSubgenres={showSubgenres}
          allowEmptyGenres
        />
        <div className="host-setup-actions">
          <button className="btn" type="button" onClick={() => setShowSubgenres((shown) => !shown)}>
            {showSubgenres ? 'Hide Sub-genres' : 'Choose Sub-genres'}
          </button>
          <button className="btn" type="button" onClick={() => setAdvancedSetup((shown) => !shown)}>
            {advancedSetup ? 'Use Simple Host Setup' : 'Advanced Host Setup'}
          </button>
        </div>
        <DifficultyPicker id="host-difficulty" totalTropes={hostTotalTropes} onChange={setHostTotalTropes} />
        {advancedSetup && (
          <>
            <label className="checkbox-label">
              <input type="checkbox" checked={hostFreeSpace} onChange={(e) => setHostFreeSpace(e.target.checked)} />
              Free center space
            </label>
            <label className="checkbox-label">
              <input
                type="checkbox"
                checked={customRatios}
                onChange={(event) => setCustomRatios(event.target.checked)}
              />
              Use custom genre and sub-genre ratios
            </label>
            {customRatios && (
              <GeneralPercentSliders
                genres={hostGenres}
                subgenreSelections={hostSubgenreSelections}
                genrePercents={hostGenrePercents}
                subgenrePercents={hostSubgenrePercents}
                onChange={(nextGenres, nextSubgenres) => {
                  setHostGenrePercents(nextGenres);
                  setHostSubgenrePercents(nextSubgenres);
                }}
              />
            )}
            <CustomTropesEditor customTropes={hostCustomTropes} onChange={setHostCustomTropes} />
            <GameRulesFields idPrefix="host-rules" {...hostRules} onChange={setHostRules} />
          </>
        )}
        <MovieLookup onFound={handleMovieFound} onMovieSelected={setHostMovie} allowManualTitle />
      </div>
      {account && (
        <Suspense fallback={<p role="status">Loading host account...</p>}>
          <HostAccountPanel account={account} onResume={onResumeHostGame} busy={busy} />
        </Suspense>
      )}
      <ErrorModal message={localError || error} onClose={() => (localError ? setLocalError('') : onDismissError())} />
      {hostSetupIssues && (
        <ModalShell onClose={() => setHostSetupIssues(null)}>
          <div className="modal-content">
            <h3>Before You Host</h3>
            {hostSetupIssues.missingName && (
              <>
                <label htmlFor="modal-host-name">Your name</label>
                <input
                  id="modal-host-name"
                  type="text"
                  maxLength={20}
                  value={modalHostName}
                  onChange={(event) => setModalHostName(event.target.value)}
                />
              </>
            )}
            {hostSetupIssues.missingGenres && <p className="hint">Choose at least one genre before hosting a game.</p>}
            <div className="claim-vote-buttons cancel-claim-btn">
              {hostSetupIssues.missingName ? (
                <button className="btn agree" onClick={handleSaveModalName}>
                  Continue
                </button>
              ) : (
                <button className="btn" onClick={() => setHostSetupIssues(null)}>
                  Back to Setup
                </button>
              )}
            </div>
          </div>
        </ModalShell>
      )}
      {joinSetupIssues && (
        <ModalShell onClose={() => setJoinSetupIssues(null)}>
          <div className="modal-content">
            <h3>Before You Join</h3>
            {joinSetupIssues.missingName && (
              <>
                <label htmlFor="modal-join-name">Your name</label>
                <input
                  id="modal-join-name"
                  type="text"
                  maxLength={20}
                  value={modalJoinName}
                  onChange={(event) => setModalJoinName(event.target.value)}
                />
              </>
            )}
            {joinSetupIssues.missingCode && (
              <>
                <label htmlFor="modal-join-code">Game code</label>
                <input
                  id="modal-join-code"
                  type="text"
                  maxLength={4}
                  className="code-input"
                  value={modalJoinCode}
                  onChange={(event) => setModalJoinCode(event.target.value.toUpperCase().slice(0, 4))}
                />
              </>
            )}
            <div className="claim-vote-buttons cancel-claim-btn">
              <button className="btn agree" onClick={handleSubmitJoinSetup}>
                Join Game
              </button>
              <button className="btn" onClick={() => setJoinSetupIssues(null)}>
                Cancel
              </button>
            </div>
          </div>
        </ModalShell>
      )}
    </section>
  );
}
