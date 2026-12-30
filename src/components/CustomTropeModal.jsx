import { useState } from 'react';
import ModalShell from './ModalShell.jsx';
import SceneContextFields, { suppliedSceneContext } from './SceneContextFields.jsx';
import { FREE_SPACE_TEXT } from '../data/tropeSettings.js';

const MAX_LENGTH = 60;

export default function CustomTropeModal({
  onSubmit,
  onCancel,
  playerCount = 2,
  tropePool = [],
  acceptedTropes = [],
  started = true,
}) {
  const isSolo = playerCount === 1;
  const [text, setText] = useState('');
  const [sceneContext, setSceneContext] = useState({ note: '', timestamp: '' });
  const [replaceExisting, setReplaceExisting] = useState(false);
  const [addUnmarked, setAddUnmarked] = useState(false);
  const [replaceText, setReplaceText] = useState('');
  const trimmed = text.trim();
  const replacements = tropePool.filter((trope) => trope !== FREE_SPACE_TEXT);
  const validReplacement = replacements.includes(replaceText);
  const poolOnly = !started || (!replaceExisting && addUnmarked);
  const invalidName = (replaceExisting || poolOnly) && (tropePool.includes(trimmed) || trimmed === FREE_SPACE_TEXT);

  function submit() {
    const context = started && !poolOnly ? suppliedSceneContext(sceneContext) : undefined;
    if (replaceExisting) onSubmit(trimmed, context, replaceText);
    else if (started && poolOnly) onSubmit(trimmed, undefined, undefined, true);
    else if (context) onSubmit(trimmed, context);
    else onSubmit(trimmed);
  }

  return (
    <ModalShell onClose={onCancel}>
      <div className="modal-content">
        <h3>📝 Submit a Custom Trope</h3>
        <p className="hint">
          {replaceExisting
            ? 'Propose a new trope to replace one already in play, without claiming that it has happened.'
            : poolOnly
              ? `Add a new trope to the shared pool without marking it as happened. Existing boards won't change unless you choose a replacement. ${isSolo ? 'Playing alone, it is added immediately.' : 'The group votes on the addition.'}`
              : `Not covered by the board? Type it in — ${
                  isSolo
                    ? "it's added to the trope pool as having happened right away."
                    : "the group votes on whether it happened, and it's added to the trope pool if approved."
                }`}
        </p>
        <label htmlFor="custom-trope-input">Trope description</label>
        <input
          id="custom-trope-input"
          type="text"
          maxLength={MAX_LENGTH}
          autoFocus
          placeholder="e.g. Someone quotes the tagline"
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <p className="hint">
          {trimmed.length} / {MAX_LENGTH}
        </p>
        {started && !replaceExisting && (
          <label className="checkbox-label">
            <input type="checkbox" checked={addUnmarked} onChange={(event) => setAddUnmarked(event.target.checked)} />
            Add without claiming it happened
          </label>
        )}
        <label className="checkbox-label">
          <input
            type="checkbox"
            checked={replaceExisting}
            disabled={!replacements.length}
            onChange={(event) => setReplaceExisting(event.target.checked)}
          />
          Replace an existing trope
        </label>
        {replaceExisting && (
          <>
            <label htmlFor="custom-trope-replacement">Trope to replace</label>
            <select
              id="custom-trope-replacement"
              value={replaceText}
              onChange={(event) => setReplaceText(event.target.value)}
            >
              <option value="">Choose a trope from the entire game pool</option>
              {replacements.map((trope) => (
                <option key={trope} value={trope}>
                  {trope}
                  {acceptedTropes.includes(trope) ? ' (accepted)' : ''}
                </option>
              ))}
            </select>
            <p className="hint">
              You can replace a trope even if it is not on your board. Approval replaces it throughout the game pool and
              every affected board without changing the pool size. The new trope starts unmarked and must be claimed
              later. Existing marks, wagers, and successful-call markers for the old trope are removed; bingos may be
              lost. {isSolo ? 'Playing alone, this applies immediately.' : 'The group votes on the full swap.'}
            </p>
            {replaceText && !validReplacement && <p role="alert">That trope is no longer in play. Choose another.</p>}
          </>
        )}
        {invalidName && (
          <p role="alert">Choose a new custom trope that is not already in the game pool or named FREE SPACE.</p>
        )}
        {started && !poolOnly && <SceneContextFields value={sceneContext} onChange={setSceneContext} />}
        <div className="claim-vote-buttons cancel-claim-btn">
          <button
            className="btn agree"
            disabled={!trimmed || invalidName || (replaceExisting && !validReplacement)}
            onClick={submit}
          >
            {isSolo ? 'Submit' : 'Submit for approval'}
          </button>
          <button className="btn" onClick={onCancel}>
            Cancel
          </button>
        </div>
      </div>
    </ModalShell>
  );
}
