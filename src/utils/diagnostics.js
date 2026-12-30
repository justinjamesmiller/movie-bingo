const STORAGE_KEY = 'movie-bingo-diagnostics';
const MAX_EVENTS = 30;
export const MAX_DETAILS_LENGTH = 2000;

// sessionStorage keeps the history through the page refresh people use to recover from a disconnect.
function readEvents() {
  try {
    const saved = JSON.parse(sessionStorage.getItem(STORAGE_KEY));
    return Array.isArray(saved)
      ? saved
          .filter((event) => event && typeof event.at === 'string' && typeof event.label === 'string')
          .slice(-MAX_EVENTS)
          .map((event) => ({ at: event.at.slice(0, 24), label: event.label.slice(0, 160) }))
      : [];
  } catch {
    return [];
  }
}

export function recordDiagnostic(label) {
  const events = readEvents();
  const text = String(label).slice(0, 160);
  if (events.at(-1)?.label === text) return;
  try {
    sessionStorage.setItem(
      STORAGE_KEY,
      JSON.stringify([...events, { at: new Date().toISOString(), label: text }].slice(-MAX_EVENTS)),
    );
  } catch {
    // Diagnostics are optional when storage is unavailable.
  }
}

export function describeDiagnostics({ connectionStatus, gameState, myId }) {
  const summary = [
    `Build: ${import.meta.env.VITE_BUILD_SHA || 'unknown'} ${import.meta.env.VITE_BUILD_DATE || ''}`.trim(),
    `Browser: ${navigator.userAgent.slice(0, 250)}`,
    `Screen: ${window.innerWidth}x${window.innerHeight}`,
    `Online: ${navigator.onLine ? 'yes' : 'no'} | Network: ${navigator.connection?.effectiveType || 'unknown'}`,
    gameState
      ? [
          `Game: ${gameState.gameOver ? 'ended' : gameState.started ? 'playing' : 'lobby'}`,
          gameState.hostIds?.includes(myId) ? 'host' : 'player',
          `${Object.keys(gameState.players).length} players`,
          `connection ${connectionStatus}`,
        ].join(' | ')
      : 'Game: not in a game',
    'Recent events (UTC, newest last):',
  ].join('\n');
  const lines = readEvents().map((event) => `${String(event.at).slice(11, 19)} ${event.label}`);
  while (lines.length && `${summary}\n${lines.join('\n')}`.length > MAX_DETAILS_LENGTH) lines.shift();
  return `${summary}\n${lines.join('\n')}`.slice(0, MAX_DETAILS_LENGTH);
}
