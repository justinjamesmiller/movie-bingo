import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';

function loadWorker({ cached, fetched, networkError }) {
  const listeners = {};
  const put = vi.fn();
  const fetch = vi.fn(async () => {
    if (networkError) throw networkError;
    return fetched;
  });
  const caches = { match: vi.fn(async () => cached), open: vi.fn(async () => ({ put })) };
  const self = {
    location: { origin: 'https://example.test' },
    addEventListener: (type, listener) => (listeners[type] = listener),
  };
  new Function('self', 'caches', 'fetch', readFileSync('public/sw.js', 'utf8'))(self, caches, fetch);
  const request = (path, options = {}) => {
    let response;
    listeners.fetch({
      request: { method: 'GET', url: `https://example.test${path}`, ...options },
      respondWith: (value) => (response = value),
    });
    return response;
  };
  return { request, fetch, put };
}

const response = (ok, label) => ({ ok, label, clone: () => ({ label }) });

describe('service worker caching', () => {
  it('falls back to the cached page when the network is unavailable without caching a failed request', async () => {
    const cached = response(true, 'cached');
    const { request, fetch, put } = loadWorker({ cached, networkError: new TypeError('Offline') });
    expect(await request('/movie-bingo/')).toBe(cached);
    expect(fetch).toHaveBeenCalledOnce();
    expect(put).not.toHaveBeenCalled();
  });

  it('leaves cross-origin requests and non-GET operations to the browser without intercepting or caching them', () => {
    const { request, fetch, put } = loadWorker({});
    expect(request('/movie-bingo/', { method: 'POST' })).toBeUndefined();
    expect(request('/', { url: 'https://supabase.example/functions/v1/game-relay' })).toBeUndefined();
    expect(fetch).not.toHaveBeenCalled();
    expect(put).not.toHaveBeenCalled();
  });

  it('serves a cached hashed asset without using the network', async () => {
    const cached = response(true, 'cached');
    const { request, fetch } = loadWorker({ cached, fetched: response(true, 'network') });
    expect(await request('/movie-bingo/assets/index-abc.js')).toBe(cached);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('checks the network first for the page so new releases are picked up', async () => {
    const fetched = response(true, 'network');
    const { request } = loadWorker({ cached: response(true, 'cached'), fetched });
    expect(await request('/movie-bingo/')).toBe(fetched);
  });

  it('does not keep a failed asset response', async () => {
    const { request, put } = loadWorker({ cached: undefined, fetched: response(false, 'missing') });
    await request('/movie-bingo/assets/gone.js');
    await Promise.resolve();
    expect(put).not.toHaveBeenCalled();
  });
});
