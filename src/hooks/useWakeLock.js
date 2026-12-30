import { useEffect } from 'react';

export function isWakeLockSupported() {
  return typeof navigator !== 'undefined' && !!navigator.wakeLock;
}

// Browsers drop the lock whenever the tab is hidden, so it is re-requested on return.
export function useWakeLock(active) {
  useEffect(() => {
    if (!active || !isWakeLockSupported()) return undefined;
    let lock = null;
    let pending = false;
    let cancelled = false;

    async function acquire() {
      if (pending || document.visibilityState !== 'visible' || (lock && !lock.released)) return;
      pending = true;
      try {
        const next = await navigator.wakeLock.request('screen');
        if (cancelled) await next.release();
        else lock = next;
      } catch {
        // Denied (for example on low battery); the game works without it.
      } finally {
        pending = false;
      }
    }

    acquire();
    document.addEventListener('visibilitychange', acquire);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', acquire);
      lock?.release().catch(() => {});
    };
  }, [active]);
}
