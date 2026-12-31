import { useCallback, useEffect, useState } from 'react';
import { getSupabaseClient } from '../net/supabaseClient.js';
import { RelayApi } from '../net/relayApi.js';
import { isVerifiedHostAccount } from '../utils/hostAccount.js';
import { saveHostCaptchaReceipt } from '../utils/hostCaptchaReceipt.js';

export function useHostAccount(verifyHost) {
  const [client, setClient] = useState(null);
  const [identity, setIdentity] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let current = true;
    let receivedAuthEvent = false;
    let subscription;
    function fail(failure) {
      if (!current) return;
      setError(failure.message || 'Could not initialize sign-in.');
      setLoading(false);
    }
    getSupabaseClient()
      .then((supabase) => {
        if (!current) return;
        setClient(supabase);
        const callback = new URLSearchParams(window.location.hash.slice(1));
        if (callback.has('error')) {
          setError('That sign-in link could not be verified. Request a new link.');
          window.history.replaceState(null, '', window.location.pathname + window.location.search);
        }
        subscription = supabase.auth.onAuthStateChange((_event, session) => {
          if (!current) return;
          if (_event === 'SIGNED_OUT') saveHostCaptchaReceipt(null);
          receivedAuthEvent = true;
          setIdentity(session?.user || null);
          if (isVerifiedHostAccount(session?.user)) setError('');
          setLoading(false);
        }).data.subscription;
        supabase.auth
          .getSession()
          .then(({ data, error: sessionError }) => {
            if (!current || receivedAuthEvent) return;
            if (sessionError) setError(sessionError.message || 'Could not check your sign-in.');
            else setIdentity(data?.session?.user || null);
            setLoading(false);
          })
          .catch((failure) => {
            if (current && !receivedAuthEvent) {
              setError(failure.message || 'Could not check your sign-in.');
              setLoading(false);
            }
          });
      })
      .catch(fail);
    return () => {
      current = false;
      subscription?.unsubscribe();
    };
  }, []);

  const requestLink = useCallback(
    async (email) => {
      if (!client) throw new Error('Sign-in is not available. Check the Supabase configuration.');
      const address = email.trim();
      if (!address) throw new Error('Enter your email address.');
      if (verifyHost) await verifyHost(address);
      const { error } = await client.auth.signInWithOtp({
        email: address,
        options: { emailRedirectTo: window.location.origin + window.location.pathname },
      });
      if (error) throw error;
    },
    [client, verifyHost],
  );

  const signOut = useCallback(async () => {
    if (!client) throw new Error('Sign-in is not available.');
    const { error } = await client.auth.signOut({ scope: 'local' });
    if (error) throw error;
    saveHostCaptchaReceipt(null);
  }, [client]);

  const verifyCode = useCallback(
    async (email, code) => {
      if (!client) throw new Error('Sign-in is not available. Check the Supabase configuration.');
      const address = email.trim();
      const token = code.trim();
      if (!address) throw new Error('Enter your email address.');
      // Supabase's configured email code length can be 6 to 10 digits.
      if (!/^\d{6,10}$/.test(token)) throw new Error('Enter the code from your email.');
      const { data, error } = await client.auth.verifyOtp({ email: address, token, type: 'email' });
      if (error) throw error;
      if (!isVerifiedHostAccount(data?.session?.user)) {
        throw new Error('Could not confirm your sign-in. Request a new email and try again.');
      }
    },
    [client],
  );

  const listGames = useCallback(
    async (cursor) => {
      if (!client) throw new Error('Sign-in is not available.');
      const data = await new RelayApi(() => client).request('list-host-games', cursor ? { cursor } : {});
      const validCode = (code) => typeof code === 'string' && /^[A-HJ-NP-Z2-9]{4}$/.test(code);
      if (
        !Array.isArray(data?.games) ||
        data.games.some(
          (game) =>
            !game ||
            !validCode(game.code) ||
            typeof game.name !== 'string' ||
            (game.movie !== null && typeof game.movie !== 'string') ||
            !Number.isFinite(Date.parse(game.expiresAt)) ||
            typeof game.started !== 'boolean' ||
            typeof game.gameOver !== 'boolean',
        ) ||
        (data.nextCursor !== null && !validCode(data.nextCursor))
      ) {
        throw new Error('Could not read the hosted-game list.');
      }
      return data;
    },
    [client],
  );

  const deleteGame = useCallback(
    async (code) => {
      if (!client) throw new Error('Sign-in is not available.');
      await new RelayApi(() => client).request('delete-game', { code });
    },
    [client],
  );

  return {
    deleteGame,
    client,
    identity,
    user: isVerifiedHostAccount(identity) ? identity : null,
    loading,
    error,
    requestLink,
    verifyCode,
    signOut,
    listGames,
  };
}
