// Optional, anonymous reasons a voter can attach to a "disagree" vote.
// Shared by ClaimModal (options shown) and relay.js (validation), keyed by claim kind.
const DEFAULT_RATIONALES = ['Not on screen', 'Not clear enough', 'Need more context'];
const POOL_RATIONALES = ['Not suitable for this game', 'Too vague', 'Too similar to an existing trope'];

const RATIONALES_BY_KIND = {
  mark: DEFAULT_RATIONALES,
  unmark: DEFAULT_RATIONALES,
  replace: ['It could still happen', 'It fits this movie', 'I wagered on it'],
  rules: ['Keep the current rules', 'Too late in the movie', 'Too confusing'],
};

export function getDisagreeRationales(kind, poolOnly = false) {
  return poolOnly ? POOL_RATIONALES : RATIONALES_BY_KIND[kind] || DEFAULT_RATIONALES;
}

export function isValidDisagreeRationale(kind, rationale, poolOnly = false) {
  return getDisagreeRationales(kind, poolOnly).includes(rationale);
}
