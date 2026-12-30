import { useCallback, useEffect, useRef, useState } from 'react';
import { getSupabaseClient } from '../net/supabaseClient.js';
import { RelayApi } from '../net/relayApi.js';
import { getHostCaptchaReceipt, saveHostCaptchaReceipt } from '../utils/hostCaptchaReceipt.js';

export function useHostVerification() {
  const [challenge, setChallenge] = useState(null);
  const pending = useRef(null);

  const cancel = useCallback(() => {
    if (pending.current) pending.current.cancelled = true;
    pending.current?.reject?.(new Error('Host verification cancelled.'));
    pending.current = null;
    setChallenge(null);
  }, []);

  useEffect(
    () => () => {
      if (pending.current) pending.current.cancelled = true;
      pending.current?.reject?.(new Error('Host verification cancelled.'));
      pending.current = null;
    },
    [],
  );

  const verifyHost = useCallback(async (email) => {
    if (pending.current) throw new Error('Host verification is already in progress.');
    const request = { cancelled: false };
    pending.current = request;
    try {
      const supabase = await getSupabaseClient();
      const api = new RelayApi(() => supabase);
      await api.ensureAuthenticated();
      const receipt = getHostCaptchaReceipt();
      const values = { ...(receipt && { receipt }), ...(email && { email }) };
      const result = await api.request('verify-host', values, { timeout: 15000 });
      if (request.cancelled) throw new Error('Host verification cancelled.');
      if (
        result?.required === false &&
        (result.receipt === null || (typeof result.receipt === 'string' && result.receipt.length > 0))
      ) {
        saveHostCaptchaReceipt(result.receipt);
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
