import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
let getSuggestedSubgenres;

function mockFetch(body, ok = true) {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok, json: () => Promise.resolve(body) }));
}

describe('wikidataLookup', () => {
  beforeEach(async () => {
    vi.resetModules();
    ({ getSuggestedSubgenres } = await import('./wikidataLookup.js'));
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it.each(['request', 'response body'])(
    'bounds each stalled %s attempt to 2.5 seconds and keeps plot suggestions after one retry',
    async (stage) => {
      vi.useFakeTimers();
      const stalled = new Promise(() => {});
      vi.stubGlobal(
        'fetch',
        vi.fn().mockReturnValue(stage === 'request' ? stalled : Promise.resolve({ ok: true, json: () => stalled })),
      );
      const onRetry = vi.fn();
      const onFallback = vi.fn();
      const lookup = getSuggestedSubgenres('tt27911000', 'A family returns home for Christmas Eve.', {
        onRetry,
        onFallback,
      });
      let settled = false;
      lookup.then(() => {
        settled = true;
      });
      await vi.advanceTimersByTimeAsync(2499);
      expect(settled).toBe(false);
      await vi.advanceTimersByTimeAsync(1);
      expect(fetch).toHaveBeenCalledTimes(2);
      expect(onRetry).toHaveBeenCalledTimes(1);
      expect(onFallback).not.toHaveBeenCalled();
      expect(settled).toBe(false);
      await vi.advanceTimersByTimeAsync(2499);
      expect(settled).toBe(false);
      await vi.advanceTimersByTimeAsync(1);
      await expect(lookup).resolves.toEqual([{ genre: 'holiday', subgenre: 'christmas' }]);
      expect(fetch.mock.calls[0][1].signal.aborted).toBe(true);
      expect(fetch.mock.calls[1][1].signal.aborted).toBe(true);
      expect(onFallback).toHaveBeenCalledWith('unavailable');
      expect(vi.getTimerCount()).toBe(0);
    },
  );

  it('notifies the caller when retrying and uses the successful retry', async () => {
    vi.useFakeTimers();
    const onRetry = vi.fn();
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockReturnValueOnce(new Promise(() => {}))
        .mockResolvedValueOnce({
          ok: true,
          json: async () => ({ results: { bindings: [{ genreLabel: { value: 'Christmas film' } }] } }),
        }),
    );
    const lookup = getSuggestedSubgenres('tt27911000', '', { onRetry });
    await vi.advanceTimersByTimeAsync(2500);
    await expect(lookup).resolves.toEqual([{ genre: 'holiday', subgenre: 'christmas' }]);
    expect(onRetry).toHaveBeenCalledTimes(1);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('cancels a stalled retry immediately and preserves plot-based suggestions', async () => {
    vi.useFakeTimers();
    const controller = new AbortController();
    const onRetry = vi.fn();
    const onFallback = vi.fn();
    vi.stubGlobal('fetch', vi.fn().mockReturnValue(new Promise(() => {})));
    const lookup = getSuggestedSubgenres('tt27911000', 'The story takes place on Christmas Eve.', {
      signal: controller.signal,
      onRetry,
      onFallback,
    });
    await vi.advanceTimersByTimeAsync(2500);
    expect(onRetry).toHaveBeenCalledTimes(1);
    controller.abort();
    await expect(lookup).resolves.toEqual([{ genre: 'holiday', subgenre: 'christmas' }]);
    expect(onFallback).toHaveBeenCalledWith('cancelled');
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(fetch.mock.calls[1][1].signal.aborted).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('reuses successful labels but still evaluates the current plot', async () => {
    mockFetch({ results: { bindings: [{ genreLabel: { value: 'slasher film' } }] } });
    await getSuggestedSubgenres('tt27911000');
    await expect(getSuggestedSubgenres('tt27911000', 'The story takes place on Christmas Eve.')).resolves.toEqual([
      { genre: 'horror', subgenre: 'slasher' },
      { genre: 'holiday', subgenre: 'christmas' },
    ]);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('retries unavailable responses instead of caching missing labels', async () => {
    mockFetch({}, false);
    await getSuggestedSubgenres('tt27911000');
    mockFetch({ results: { bindings: [{ genreLabel: { value: 'Christmas film' } }] } });
    await expect(getSuggestedSubgenres('tt27911000')).resolves.toEqual([{ genre: 'holiday', subgenre: 'christmas' }]);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('evicts older titles when the successful lookup cache reaches its limit', async () => {
    mockFetch({ results: { bindings: [] } });
    for (let index = 0; index <= 100; index++) await getSuggestedSubgenres(`tt${index}`);
    expect(fetch).toHaveBeenCalledTimes(101);
    await getSuggestedSubgenres('tt100');
    expect(fetch).toHaveBeenCalledTimes(101);
    await getSuggestedSubgenres('tt0');
    expect(fetch).toHaveBeenCalledTimes(102);
  });

  it('returns unique matching subgenre suggestions from Wikidata labels', async () => {
    mockFetch({
      results: {
        bindings: [
          { genreLabel: { value: 'Psychological horror film' } },
          { genreLabel: { value: 'ghost film' } },
          { genreLabel: { value: 'psychological horror film' } },
        ],
      },
    });

    await expect(getSuggestedSubgenres('tt0081505')).resolves.toEqual([
      { genre: 'horror', subgenre: 'supernatural' },
      { genre: 'horror', subgenre: 'psychological' },
    ]);
  });

  it('uses plot keywords to suggest subgenres missing from Wikidata labels', async () => {
    mockFetch({
      results: {
        bindings: [{ genreLabel: { value: 'Horror film' } }, { genreLabel: { value: 'Science fiction film' } }],
      },
    });

    await expect(
      getSuggestedSubgenres(
        'tt35538033',
        'A courier is caught in the middle of an outbreak and must survive the night.',
      ),
    ).resolves.toEqual([{ genre: 'horror', subgenre: 'zombie' }]);
  });

  it('still returns plot-based suggestions when Wikidata is unavailable', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));

    await expect(
      getSuggestedSubgenres('tt35538033', 'Survivors fight their way through a zombie outbreak.'),
    ).resolves.toEqual([{ genre: 'horror', subgenre: 'zombie' }]);
  });

  it('suggests specific TV subgenres from Wikidata labels', async () => {
    mockFetch({
      results: {
        bindings: [
          { genreLabel: { value: 'Cooking show' } },
          { genreLabel: { value: 'Dating game show' } },
          { genreLabel: { value: 'Medical drama' } },
        ],
      },
    });

    await expect(getSuggestedSubgenres('tt0000002')).resolves.toEqual([
      { genre: 'tv', subgenre: 'cooking' },
      { genre: 'tv', subgenre: 'dating' },
      { genre: 'tv', subgenre: 'game-show' },
      { genre: 'tv', subgenre: 'medical' },
    ]);
  });

  it('suggests holiday subgenres from IMDb-linked Wikidata labels but not from incidental plot mentions', async () => {
    mockFetch({
      results: {
        bindings: [{ genreLabel: { value: 'Christmas film' } }],
      },
    });

    await expect(getSuggestedSubgenres('tt0000003', 'A family visits a Christmas market.')).resolves.toEqual([
      { genre: 'holiday', subgenre: 'christmas' },
    ]);

    mockFetch({ results: { bindings: [] } });
    await expect(getSuggestedSubgenres('tt0000004', 'A Christmas tree appears in one scene.')).resolves.toEqual([]);
  });

  it('recognizes explicit Christmas story context in plot summaries such as Terrifier 3', async () => {
    mockFetch({
      results: {
        bindings: [{ genreLabel: { value: 'splatter film' } }, { genreLabel: { value: 'slasher film' } }],
      },
    });

    await expect(
      getSuggestedSubgenres(
        'tt27911000',
        'As the Christmas season approaches, the family tries to embrace the Christmas spirit. Art returns on Christmas Eve.',
      ),
    ).resolves.toEqual([
      { genre: 'horror', subgenre: 'slasher' },
      { genre: 'holiday', subgenre: 'christmas' },
    ]);
  });

  it.each([
    ['Halloween', 'halloween', 'A Halloween party is disrupted by a masked stranger.'],
    ["Valentine's Day", 'valentines-day', "The couple's Valentine's Day plans turn into a mystery."],
    ["New Year's Eve / Day", 'new-years-eve', "They race to reach New Year's Eve before the countdown."],
    ['Thanksgiving', 'thanksgiving', 'The family tries to save Thanksgiving dinner.'],
    ['Easter', 'easter', 'A child searches for an Easter egg during the Easter egg hunt.'],
    ["St. Patrick's Day", 'st-patricks-day', "The parade is threatened on St. Patrick's Day."],
    ['Hanukkah', 'hanukkah', 'They light the menorah together to celebrate Hanukkah.'],
    ['Independence Day', 'independence-day', 'The fireworks show is set for the Fourth of July.'],
    ['Lunar New Year', 'lunar-new-year', 'The family returns home for Chinese New Year.'],
  ])('suggests the %s subgenre from explicit plot context', async (_label, subgenre, plot) => {
    mockFetch({ results: { bindings: [] } });
    await expect(getSuggestedSubgenres('tt0000005', plot)).resolves.toEqual([{ genre: 'holiday', subgenre }]);
  });

  it('returns no suggestions for missing ids, failed responses, or malformed results', async () => {
    expect(await getSuggestedSubgenres('')).toEqual([]);
    mockFetch({}, false);
    expect(await getSuggestedSubgenres('tt0000001')).toEqual([]);
    mockFetch({ results: {} });
    expect(await getSuggestedSubgenres('tt0000001')).toEqual([]);
  });

  it('swallows network and JSON failures because suggestions are optional', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
    expect(await getSuggestedSubgenres('tt0000001')).toEqual([]);
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: () => Promise.reject(new Error('bad json')) }));
    expect(await getSuggestedSubgenres('tt0000001')).toEqual([]);
  });
});
