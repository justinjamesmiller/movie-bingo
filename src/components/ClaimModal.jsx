import { useEffect, useId, useRef, useState } from 'react';
import { GENRES, SUBGENRES_BY_GENRE } from '../data/tropeSettings.js';
import { getDisagreeRationales } from '../data/disagreeRationales.js';
import { useTropeDescription } from '../hooks/useTropeDescription.js';
import { formatPlayerName } from '../utils/playerName.js';
import { assessClaimVotes } from '../utils/claimVoting.js';
import ModalShell from './ModalShell.jsx';

export default function ClaimModal({
  pendingClaim,
  myId,
  players,
  onAgree,
  onDisagree,
  onCancel,
  onClose,
  onBrowseQueue,
  onShowQueue,
  started = true,
  sending = false,
}) {
  const [choosingRationale, setChoosingRationale] = useState(false);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const advancedId = useId();
  const advancedRef = useRef(null);
  const { description } = useTropeDescription(pendingClaim?.text);
  useEffect(() => {
    setChoosingRationale(false);
    setAdvancedOpen(false);
  }, [pendingClaim?.claimId]);
  useEffect(() => {
    if (advancedOpen) advancedRef.current?.querySelector('button')?.focus();
  }, [advancedOpen]);
  if (!pendingClaim) return null;

  const claimant = players.find((p) => p.id === pendingClaim.byId);
  const isClaimant = pendingClaim.byId === myId;
  const isUndo = pendingClaim.kind === 'unmark';
  const isReplace = pendingClaim.kind === 'replace';
  const isCustomReplacement = isReplace && !!pendingClaim.replacementText;
  const isWagerChange = pendingClaim.kind === 'wagerChange';
  const isReroll = pendingClaim.kind === 'reroll';
  const isRules = pendingClaim.kind === 'rules';
  const isCustom = pendingClaim.kind === 'mark' && pendingClaim.custom;
  const hasVoted = Object.prototype.hasOwnProperty.call(pendingClaim.votes, myId);
  const {
    votesIn,
    agree: agreeCount,
    needed: majorityNeeded,
    majorityReached,
    allVoted,
  } = assessClaimVotes(pendingClaim);
  const resultIsFinalizing = majorityReached || allVoted;
  const replaceGenreLabel = isReplace
    ? GENRES.find((g) => g.id === pendingClaim.genre)?.label || pendingClaim.genre
    : null;
  const replaceSubgenreLabel = isReplace
    ? (SUBGENRES_BY_GENRE[pendingClaim.genre] || []).find((s) => s.id === pendingClaim.subgenre)?.label ||
      pendingClaim.subgenre
    : null;
  const claimantLabel = formatPlayerName(claimant, 'A player');
  const additionalProposers = (pendingClaim.proposedBy || [])
    .slice(1)
    .map((id) => players.find((p) => p.id === id))
    .filter(Boolean)
    .map((player) => formatPlayerName(player));
  const rationaleCounts = pendingClaim.disagreeRationaleCounts || {};

  return (
    <ModalShell onClose={onClose}>
      <div className={`modal-content${isReplace ? ' swap-claim-modal' : ''}`}>
        {onClose && (
          <button className="btn claim-dismiss" aria-label="Close vote" onClick={onClose}>
            Close
          </button>
        )}
        {isReplace && <p className="swap-claim-kicker">TROPE SWAP</p>}
        <h3>
          {claimantLabel}
          {isReplace
            ? ' wants to swap out this trope:'
            : isWagerChange
              ? ' wants to change their wagers:'
              : isReroll
                ? ' wants a brand new board:'
                : isRules
                  ? ' wants to change the rules:'
                  : isCustom
                    ? ' wants to add a new custom trope:'
                    : isUndo
                      ? ' wants to undo this space:'
                      : ' claims this happened:'}
        </h3>
        {isWagerChange ? (
          <>
            {pendingClaim.removeTexts.length > 0 && (
              <>
                <p className="hint">Removing:</p>
                <ul className="claim-text-list">
                  {pendingClaim.removeTexts.map((text) => (
                    <li key={text}>🗑️ {text}</li>
                  ))}
                </ul>
              </>
            )}
            {pendingClaim.addTexts.length > 0 && (
              <>
                <p className="hint">Adding:</p>
                <ul className="claim-text-list">
                  {pendingClaim.addTexts.map((text) => (
                    <li key={text}>➕ {text}</li>
                  ))}
                </ul>
              </>
            )}
          </>
        ) : isReroll ? (
          <p className="hint">
            Their 25 spaces would be re-dealt from the same trope pool. Tropes the group has already accepted stay
            marked, and their current wagers are cleared.{!started && ' Their ready status will also be cleared.'}
          </p>
        ) : (
          <p className="claim-text">{pendingClaim.text}</p>
        )}
        {isRules && pendingClaim.rules?.teams?.mode === 'shared' && (
          <p className="hint">Approval may deal fresh shared team boards. Tropes already accepted stay marked.</p>
        )}
        {additionalProposers.length > 0 && <p className="hint">Also proposed by: {additionalProposers.join(', ')}</p>}
        {pendingClaim.sceneContexts?.length > 0 && (
          <section className="claim-scene-context">
            <h4>Scene context</h4>
            {pendingClaim.sceneContexts.map((context) => (
              <p key={context.playerId}>
                <strong>{formatPlayerName(players.find((player) => player.id === context.playerId))}</strong>
                {context.timestamp && ` · ${context.timestamp}`}
                <br />
                {context.note}
              </p>
            ))}
          </section>
        )}
        {description && !isWagerChange && !isReroll && (
          <p className="hint">
            <em>{description.what}</em>
          </p>
        )}
        {pendingClaim.poolOnly && (
          <p className="hint">Approval adds this trope to the game pool unmarked; existing boards do not change.</p>
        )}
        {isCustomReplacement && (
          <p className="hint">
            Replace with: <strong>{pendingClaim.replacementText}</strong>. Approval swaps this into the entire game pool
            and affected boards, unmarked. Existing marks, wagers, and successful-call markers for the old trope are
            removed, and bingos may be lost. This is not a claim that the new trope has happened.
          </p>
        )}
        {isReplace && !isCustomReplacement && (
          <p className="hint">
            The new trope would be drawn from:{' '}
            <strong>
              {replaceGenreLabel} — {replaceSubgenreLabel}
            </strong>
          </p>
        )}
        {!isClaimant && !hasVoted && sending && (
          <p className="hint vote-sending" role="status">
            <span className="loading-spinner" aria-hidden="true" /> Sending your vote…
          </p>
        )}
        {!isClaimant &&
          !hasVoted &&
          !sending &&
          (choosingRationale ? (
            <div className="vote-rationale-picker">
              <p className="hint">
                {isReplace ? 'Why keep this trope?' : 'Why are you disagreeing?'} This is optional and stays anonymous.
              </p>
              {getDisagreeRationales(pendingClaim.kind, pendingClaim.poolOnly).map((rationale) => (
                <button key={rationale} className="btn" onClick={() => onDisagree(rationale)}>
                  {rationale}
                </button>
              ))}
              <button className="btn disagree" onClick={() => onDisagree()}>
                Skip reason
              </button>
              <button className="btn" onClick={() => setChoosingRationale(false)}>
                Back
              </button>
            </div>
          ) : (
            <div className="claim-vote-buttons">
              <button className={`btn agree${isReplace ? ' swap-agree' : ''}`} onClick={onAgree}>
                {isReplace
                  ? '👍 Agree, swap it out'
                  : isWagerChange
                    ? '👍 Agree, allow it'
                    : isReroll
                      ? '👍 Agree, deal a new board'
                      : isRules
                        ? '👍 Agree, change the rules'
                        : isCustom
                          ? '👍 Agree, add it'
                          : isUndo
                            ? '👍 Agree, undo it'
                            : '👍 Agree, it happened'}
              </button>
              <button
                className={`btn disagree${isReplace ? ' swap-disagree' : ''}`}
                onClick={() => setChoosingRationale(true)}
              >
                {isReplace
                  ? '👎 Keep it as is'
                  : isWagerChange
                    ? '👎 Deny it'
                    : isReroll
                      ? '👎 Keep their board'
                      : isRules
                        ? '👎 Keep the current rules'
                        : isCustom
                          ? '👎 Reject it'
                          : isUndo
                            ? '👎 Keep it marked'
                            : '👎 Disagree'}
              </button>
            </div>
          ))}

        {Object.keys(rationaleCounts).length > 0 && (
          <p className="hint">
            Reasons shared:{' '}
            {Object.entries(rationaleCounts)
              .map(([reason, count]) => `${reason} (${count})`)
              .join(', ')}
            .
          </p>
        )}

        {(isClaimant || hasVoted) && (
          <p className="hint">
            {resultIsFinalizing ? 'Finalizing the result…' : 'Waiting for the other players to vote…'}
          </p>
        )}
        {isClaimant && (
          <button className="btn disagree cancel-claim-btn" onClick={onCancel}>
            Cancel / undo my claim
          </button>
        )}
        {!advancedOpen && (onBrowseQueue || onShowQueue) && (
          <button
            className="btn secondary-action"
            aria-expanded={advancedOpen}
            aria-controls={advancedId}
            onClick={() => setAdvancedOpen(true)}
          >
            Advanced options
          </button>
        )}
        {advancedOpen && (
          <div id={advancedId} ref={advancedRef}>
            {onBrowseQueue && (
              <button className="btn secondary-action" onClick={onBrowseQueue}>
                Queue another trope
              </button>
            )}
            {onShowQueue && (
              <button className="btn secondary-action" onClick={onShowQueue}>
                View waiting proposals
              </button>
            )}
          </div>
        )}
        <p className="hint">
          {agreeCount} agree so far ({votesIn}/{pendingClaim.totalPlayers} voted,{' '}
          {majorityReached ? 'majority reached' : allVoted ? 'all votes in' : `${majorityNeeded} needed for majority`}).
        </p>
      </div>
    </ModalShell>
  );
}
