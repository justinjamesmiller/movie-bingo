import { useEffect, useRef, useState } from 'react';
import ModalShell from './ModalShell.jsx';

let loading;
function loadTurnstile() {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  if (!loading) {
    loading = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      const timer = setTimeout(() => fail(), 15000);
      function fail() {
        clearTimeout(timer);
        script.remove();
        reject(new Error('Could not load human verification. Check your connection or content blocker and retry.'));
      }
      script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
      script.async = true;
      script.onload = () => {
        clearTimeout(timer);
        if (window.turnstile) resolve(window.turnstile);
        else fail();
      };
      script.onerror = fail;
      document.head.append(script);
    }).catch((error) => {
      loading = null;
      throw error;
    });
  }
  return loading;
}

export default function HostCaptchaModal({ onSubmit, onClose, joining = false }) {
  const container = useRef(null);
  const submitRef = useRef(onSubmit);
  submitRef.current = onSubmit;
  const sending = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    let widget;
    let turnstile;
    const sitekey = import.meta.env.VITE_TURNSTILE_SITE_KEY;
    if (!sitekey) {
      setError('Human verification is not configured. Please contact the maintainer.');
      return;
    }
    setError('');
    loadTurnstile()
      .then((api) => {
        if (!active) return;
        turnstile = api;
        widget = api.render(container.current, {
          sitekey,
          action: 'host',
          size: 'compact',
          retry: 'never',
          'refresh-expired': 'manual',
          'refresh-timeout': 'manual',
          callback: async (token) => {
            if (!active || sending.current) return;
            sending.current = true;
            setBusy(true);
            setError('');
            try {
              await submitRef.current(token);
            } catch (failure) {
              if (active) {
                setError(failure.message || 'Could not verify. Please retry.');
              }
            } finally {
              sending.current = false;
              if (active) setBusy(false);
            }
          },
          'error-callback': () => {
            if (active) setError('Human verification failed. Check your connection and retry.');
            return true;
          },
          'expired-callback': () => {
            if (active && !sending.current) {
              setError('Human verification expired. Please retry.');
            }
          },
        });
      })
      .catch((failure) => {
        if (active) setError(failure.message || 'Could not load human verification.');
      });
    return () => {
      active = false;
      if (widget !== undefined) turnstile.remove(widget);
    };
  }, [attempt]);

  return (
    <ModalShell onClose={busy ? undefined : onClose}>
      <div className="modal-content">
        <h3>{joining ? 'Quick player verification' : 'Quick host verification'}</h3>
        <p className="hint">
          {joining
            ? 'Verify once to join games on this device for up to 12 hours.'
            : 'Verify once to host games or request sign-in links for up to 12 hours. Players joining do not need this.'}
        </p>
        <div ref={container} />
        {busy && <p role="status">Verifying...</p>}
        {error && <p role="alert">{error}</p>}
        <div className="claim-vote-buttons cancel-claim-btn">
          {error && (
            <button className="btn" disabled={busy} onClick={() => setAttempt((value) => value + 1)}>
              Retry
            </button>
          )}
          <button className="btn" disabled={busy} onClick={onClose}>
            Cancel
          </button>
        </div>
      </div>
    </ModalShell>
  );
}
