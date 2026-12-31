import { useCallback, useEffect, useRef, useState } from 'react';
import { getSupabaseClient } from '../net/supabaseClient.js';
import { RelayApi } from '../net/relayApi.js';
import { getHostCaptchaReceipt, saveHostCaptchaReceipt } from '../utils/hostCaptchaReceipt.js';

const cancelledError = (request) =>
  new Error(request?.purpose === 'join' ? 'Verification cancelled.' : 'Host verification cancelled.');

export function useHostVerification() {
  const [challenge, setChallenge] = useState(null);
  const pending = useRef(null);

  const cancel = useCallback(() => {
    if (pending.current) pending.current.cancelled = true;
    pending.current?.reject?.(cancelledError(pending.current));
    pending.current = null;
    setChallenge(null);
  }, []);

  useEffect(
    () => () => {
      if (pending.current) pending.current.cancelled = true;
      pending.current?.reject?.(cancelledError(pending.current));
      pending.current = null;
    },
    [],
  );

  const verifyHost = useCallback(async (email, { purpose } = {}) => {
    if (pending.current) throw new Error('Host verification is already in progress.');
    const request = { cancelled: false, purpose };
    pending.current = request;
    try {
      const supabase = await getSupabaseClient();
      const api = new RelayApi(() => supabase);
      await api.ensureAuthenticated();
      const receipt = getHostCaptchaReceipt();
      const values = { ...(receipt && { receipt }), ...(email && { email }), ...(purpose && { purpose }) };
      const result = await api.request('verify-host', values, { timeout: 15000 });
      if (request.cancelled) throw cancelledError(request);
      if (
        result?.required === false &&
        (result.receipt === null || (typeof result.receipt === 'string' && result.receipt.length > 0))
      ) {
        // A null receipt means this check is off; keep any receipt the other check still needs.
        if (result.receipt) saveHostCaptchaReceipt(result.receipt);
        return;
      }
      if (result?.required !== true) throw new Error('Could not read host verification status.');
      await new Promise((resolve, reject) => {
        Object.assign(request, { api, values, resolve, reject });
        setChallenge(request);
      });
    } finally {
      if (pending.current === request) pending.current = null;
    }
  }, []);

  const submit = useCallback(async (captchaToken) => {
    const request = pending.current;
    if (!request?.api) return;
    const result = await request.api.request('verify-host', { ...request.values, captchaToken }, { timeout: 15000 });
    if (pending.current !== request) return;
    if (result?.required !== false || typeof result.receipt !== 'string' || !result.receipt) {
      throw new Error('Could not confirm human verification. Please retry.');
    }
    saveHostCaptchaReceipt(result.receipt);
    pending.current = null;
    setChallenge(null);
    request.resolve();
  }, []);

  return { challenge, verifyHost, submit, cancel };
}
