import { useEffect, useRef, useState } from 'react';
import { getSuggestedSubgenres } from '../net/wikidataLookup.js';

export function useSubgenreSuggestions() {
  const controllerRef = useRef(null);
  const mountedRef = useRef(true);
  const [retrying, setRetrying] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      controllerRef.current?.abort();
    };
  }, []);

  async function lookup(imdbID, plot) {
    if (!mountedRef.current) return null;
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    setMessage('');
    setRetrying(false);
    let fallback = false;
    try {
      const suggestions = await getSuggestedSubgenres(imdbID, plot, {
        signal: controller.signal,
        onRetry: () => {
          if (!mountedRef.current || controllerRef.current !== controller) return;
          setRetrying(true);
          setMessage('Wikidata took too long. Retrying sub-genre suggestions once…');
        },
        onFallback: (reason) => {
          if (!mountedRef.current || controllerRef.current !== controller) return;
          fallback = true;
          setMessage(
            reason === 'cancelled'
              ? 'Retry cancelled. Using plot-based suggestions; you can adjust sub-genres manually.'
              : 'Wikidata is unavailable. Using plot-based suggestions; you can adjust sub-genres manually.',
          );
        },
      });
      if (!mountedRef.current || controllerRef.current !== controller) return null;
      if (!fallback) setMessage('');
      return suggestions;
    } finally {
      if (mountedRef.current && controllerRef.current === controller) setRetrying(false);
    }
  }

  function stop() {
    const controller = controllerRef.current;
    controllerRef.current = null;
    controller?.abort();
    setMessage('');
    setRetrying(false);
  }

  return { lookup, retrying, message, cancel: () => controllerRef.current?.abort(), stop };
}
