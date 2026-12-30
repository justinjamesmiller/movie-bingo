// Optional enhancement on top of movieLookup.js: Wikidata's "genre" property
// (P136) on film entries often includes much more specific tags than OMDb's
// broad Genre field (e.g. "slasher film", "zombie film", "heist film") -- we
// use it to *suggest* sub-genre picks, since OMDb/IMDb alone only gives
// top-level genres. No API key or registration needed at all (Wikidata's
// public SPARQL endpoint is free/open); this is inherently best-effort since
// Wikidata's genre labels are free text (not a fixed enum), so
// LABEL_SUBGENRE_MAP below is a hand-picked set of common phrasings, not
// exhaustive.
const SPARQL_ENDPOINT = 'https://query.wikidata.org/sparql';
const LOOKUP_TIMEOUT_MS = 2500;
const MAX_CACHED_TITLES = 100;
const labelCache = new Map();

// Each entry: if ANY of `match` appears in a Wikidata genre label or the plot,
// suggest that {genre, subgenre}.
const LABEL_SUBGENRE_MAP = [
  { match: ['slasher'], genre: 'horror', subgenre: 'slasher' },
  {
    match: ['haunted house', 'haunting', 'possession', 'exorcism', 'supernatural', 'ghost', 'seance'],
    genre: 'horror',
    subgenre: 'supernatural',
  },
  { match: ['zombie', 'undead', 'outbreak', 'infection'], genre: 'horror', subgenre: 'zombie' },
  { match: ['found footage'], genre: 'horror', subgenre: 'found-footage' },
  { match: ['psychological horror', 'psychological thriller'], genre: 'horror', subgenre: 'psychological' },
  { match: ['monster', 'creature', 'kaiju'], genre: 'horror', subgenre: 'creature' },
  { match: ['heist', 'caper'], genre: 'action', subgenre: 'heist' },
  { match: ['spy', 'espionage'], genre: 'action', subgenre: 'spy-espionage' },
  { match: ['martial arts', 'kung fu', 'karate', 'wuxia'], genre: 'action', subgenre: 'martial-arts' },
  { match: ['disaster'], genre: 'action', subgenre: 'disaster' },
  { match: ['space opera', 'space western'], genre: 'sci-fi', subgenre: 'space-opera' },
  { match: ['dystopia', 'dystopian', 'post-apocalyptic'], genre: 'sci-fi', subgenre: 'dystopian' },
  { match: ['sword and sorcery', 'high fantasy', 'epic fantasy'], genre: 'fantasy', subgenre: 'epic-fantasy' },
  { match: ['fairy tale', 'fable'], genre: 'fantasy', subgenre: 'fairy-tale' },
  {
    match: ['whodunit', 'murder mystery', 'detective fiction', 'mystery film'],
    genre: 'thriller',
    subgenre: 'mystery-whodunit',
  },
  { match: ['film noir', 'neo-noir'], genre: 'thriller', subgenre: 'noir-crime' },
  { match: ['romantic comedy'], genre: 'comedy', subgenre: 'rom-com' },
  { match: ['parody', 'spoof', 'mockumentary'], genre: 'comedy', subgenre: 'spoof-parody' },
  { match: ['buddy film', 'buddy cop'], genre: 'comedy', subgenre: 'buddy-comedy' },
  { match: ['workplace comedy'], genre: 'comedy', subgenre: 'workplace' },
  { match: ['period drama', 'costume drama', 'regency romance'], genre: 'romance', subgenre: 'period-romance' },
  { match: ['melodrama', 'romantic drama'], genre: 'romance', subgenre: 'romantic-drama' },
  { match: ['legal drama', 'courtroom'], genre: 'drama', subgenre: 'legal' },
  { match: ['family drama', 'family film'], genre: 'drama', subgenre: 'family-drama' },
  { match: ['true crime'], genre: 'documentary', subgenre: 'true-crime' },
  { match: ['nature documentary', 'wildlife'], genre: 'documentary', subgenre: 'nature' },
  { match: ['pirate', 'swashbuckler'], genre: 'adventure', subgenre: 'pirate' },
  { match: ['treasure hunt', 'treasure'], genre: 'adventure', subgenre: 'treasure-hunt' },
  { match: ['survival film', 'survival'], genre: 'adventure', subgenre: 'survival' },
  { match: ['computer animation', 'cgi'], genre: 'animation', subgenre: 'computer-animation' },
  { match: ['stop motion', 'stop-motion'], genre: 'animation', subgenre: 'stop-motion' },
  { match: ['anime'], genre: 'animation', subgenre: 'anime' },
  { match: ['music biopic', 'musical biographical'], genre: 'biography', subgenre: 'music-biopic' },
  { match: ['sports biopic', 'sports biography'], genre: 'biography', subgenre: 'sports-biopic' },
  { match: ['political biography', 'political biopic'], genre: 'biography', subgenre: 'political-biopic' },
  { match: ['family comedy'], genre: 'family', subgenre: 'family-comedy' },
  { match: ['family adventure'], genre: 'family', subgenre: 'family-adventure' },
  { match: ["children's fantasy", 'childrens fantasy'], genre: 'family', subgenre: 'children-fantasy' },
  { match: ['historical drama'], genre: 'history', subgenre: 'historical-drama' },
  { match: ['historical epic'], genre: 'history', subgenre: 'historical-epic' },
  { match: ['historical romance'], genre: 'history', subgenre: 'historical-romance' },
  { match: ['concert film'], genre: 'music', subgenre: 'concert-film' },
  { match: ['music documentary'], genre: 'music', subgenre: 'music-documentary' },
  { match: ['jukebox musical'], genre: 'musical', subgenre: 'jukebox-musical' },
  { match: ['animated musical'], genre: 'musical', subgenre: 'animated-musical' },
  { match: ['sports drama'], genre: 'sport', subgenre: 'sports-drama' },
  { match: ['sports comedy'], genre: 'sport', subgenre: 'sports-comedy' },
  { match: ['racing film', 'auto racing'], genre: 'sport', subgenre: 'racing' },
  { match: ['anti-war', 'anti war'], genre: 'war', subgenre: 'anti-war' },
  { match: ['prisoner of war', 'prisoner-of-war'], genre: 'war', subgenre: 'prisoner-of-war' },
  { match: ['combat film'], genre: 'war', subgenre: 'combat' },
  { match: ['revisionist western'], genre: 'western', subgenre: 'revisionist-western' },
  { match: ['space western'], genre: 'western', subgenre: 'space-western' },
  { match: ['reality television', 'reality tv'], genre: 'tv', subgenre: 'reality-tv' },
  { match: ['cooking show', 'cookery', 'culinary', 'food reality television'], genre: 'tv', subgenre: 'cooking' },
  { match: ['dating show', 'dating game show', 'romance reality'], genre: 'tv', subgenre: 'dating' },
  { match: ['game show'], genre: 'tv', subgenre: 'game-show' },
  { match: ['medical drama', 'medical television', 'hospital drama'], genre: 'tv', subgenre: 'medical' },
  { match: ['talk show'], genre: 'tv', subgenre: 'talk-show' },
  { match: ['home renovation', 'home improvement', 'property show'], genre: 'tv', subgenre: 'home-renovation' },
  { match: ['talent show', 'talent competition', 'singing competition'], genre: 'tv', subgenre: 'talent-competition' },
  { match: ['travel documentary', 'travel show', 'travel television'], genre: 'tv', subgenre: 'travel' },
  { match: ['lifestyle television', 'lifestyle show'], genre: 'tv', subgenre: 'lifestyle' },
  { match: ['docuseries', 'documentary series'], genre: 'tv', subgenre: 'docuseries' },
  {
    match: ['christmas film'],
    plotMatch: ['christmas eve', 'christmas day', 'christmas morning', 'christmas season', 'christmas spirit'],
    genre: 'holiday',
    subgenre: 'christmas',
    usePlot: false,
  },
  {
    match: ['halloween film'],
    plotMatch: ['halloween night', 'on halloween', 'halloween party', 'halloween festivities', 'trick-or-treat'],
    genre: 'holiday',
    subgenre: 'halloween',
    usePlot: false,
  },
  {
    match: ["valentine's day film", 'valentines day film'],
    plotMatch: ["valentine's day", 'valentines day', "valentine's dance", "valentine's party"],
    genre: 'holiday',
    subgenre: 'valentines-day',
    usePlot: false,
  },
  {
    match: ["new year's eve film", 'new years eve film', "new year's day film", 'new years day film'],
    plotMatch: [
      "new year's eve",
      'new years eve',
      "new year's day",
      'new years day',
      'new year countdown',
      'countdown to midnight',
    ],
    genre: 'holiday',
    subgenre: 'new-years-eve',
    usePlot: false,
  },
  {
    match: ['thanksgiving film'],
    plotMatch: [
      'thanksgiving day',
      'thanksgiving dinner',
      'thanksgiving meal',
      'thanksgiving weekend',
      'thanksgiving holiday',
      'turkey day',
    ],
    genre: 'holiday',
    subgenre: 'thanksgiving',
    usePlot: false,
  },
  {
    match: ['easter film'],
    plotMatch: ['easter sunday', 'easter weekend', 'easter egg hunt', 'easter bunny', 'easter service'],
    genre: 'holiday',
    subgenre: 'easter',
    usePlot: false,
  },
  {
    match: ["st. patrick's day film", "saint patrick's day film", 'st patricks day film'],
    plotMatch: [
      "st. patrick's day",
      "st patrick's day",
      "saint patrick's day",
      'st. patricks day',
      'st patricks day',
      "st. paddy's day",
      'st paddys day',
    ],
    genre: 'holiday',
    subgenre: 'st-patricks-day',
    usePlot: false,
  },
  {
    match: ['hanukkah film', 'chanukah film'],
    plotMatch: ['hanukkah', 'chanukah', 'hanukkah candles', 'festival of lights'],
    genre: 'holiday',
    subgenre: 'hanukkah',
    usePlot: false,
  },
  {
    match: ['independence day film', 'fourth of july film'],
    plotMatch: ['independence day', 'fourth of july', '4th of july', 'july fourth', 'july 4th'],
    genre: 'holiday',
    subgenre: 'independence-day',
    usePlot: false,
  },
  {
    match: ['lunar new year film', 'chinese new year film', 'spring festival film'],
    plotMatch: ['lunar new year', 'chinese new year', 'spring festival', 'seollal', 'vietnamese new year'],
    genre: 'holiday',
    subgenre: 'lunar-new-year',
    usePlot: false,
  },
];

function normalizeMatchText(value) {
  return value.toLowerCase().replace(/[‘’]/g, "'");
}

// Returns best-effort suggestions from Wikidata genre labels and an optional
// plot summary. Plot matches are approximate and should never block a lookup.
export async function getSuggestedSubgenres(imdbID, plot = '', { signal, onRetry, onFallback } = {}) {
  const plotText = typeof plot === 'string' ? normalizeMatchText(plot) : '';
  if (!imdbID) return suggestFromLabelsAndPlot([], plotText);
  if (labelCache.has(imdbID)) return suggestFromLabelsAndPlot(labelCache.get(imdbID), plotText);
  const query = `
    SELECT ?genreLabel WHERE {
      ?film wdt:P345 "${imdbID}".
      ?film wdt:P136 ?genre.
      SERVICE wikibase:label { bd:serviceParam wikibase:language "en". }
    }
  `;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const labels = await fetchGenreLabels(query, signal);
      if (labelCache.size >= MAX_CACHED_TITLES) labelCache.delete(labelCache.keys().next().value);
      labelCache.set(imdbID, labels);
      return suggestFromLabelsAndPlot(labels, plotText);
    } catch (error) {
      if (error.name === 'TimeoutError' && attempt === 0 && !signal?.aborted) {
        onRetry?.();
        continue;
      }
      onFallback?.(signal?.aborted ? 'cancelled' : 'unavailable');
      return suggestFromLabelsAndPlot([], plotText);
    }
  }
}

async function fetchGenreLabels(query, signal) {
  const controller = new AbortController();
  let timeout;
  let cancel;
  const deadline = new Promise((_, reject) => {
    cancel = () => {
      controller.abort();
      reject(new DOMException('Wikidata lookup cancelled.', 'AbortError'));
    };
    if (signal?.aborted) {
      cancel();
      return;
    }
    signal?.addEventListener('abort', cancel, { once: true });
    timeout = setTimeout(() => {
      reject(new DOMException('Wikidata lookup timed out.', 'TimeoutError'));
      controller.abort();
    }, LOOKUP_TIMEOUT_MS);
  });
  try {
    return await Promise.race([
      (async () => {
        if (controller.signal.aborted) throw new DOMException('Wikidata lookup cancelled.', 'AbortError');
        const res = await fetch(`${SPARQL_ENDPOINT}?query=${encodeURIComponent(query)}&format=json`, {
          headers: { Accept: 'application/sparql-results+json' },
          signal: controller.signal,
        });
        if (!res.ok) throw new Error('Wikidata lookup unavailable.');
        const data = await res.json();
        if (!Array.isArray(data.results?.bindings)) throw new Error('Invalid Wikidata lookup response.');
        return data.results.bindings.map((b) => normalizeMatchText(b.genreLabel?.value || ''));
      })(),
      deadline,
    ]);
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener('abort', cancel);
  }
}

function suggestFromLabelsAndPlot(labels, plot) {
  const suggestions = [];
  const seen = new Set();
  for (const entry of LABEL_SUBGENRE_MAP) {
    const labelHit = entry.match.some((phrase) => labels.some((label) => label.includes(phrase)));
    const plotHit =
      entry.plotMatch?.some((phrase) => plot.includes(phrase)) ||
      (entry.usePlot !== false && entry.match.some((phrase) => plot && plot.includes(phrase)));
    const hit = labelHit || plotHit;
    if (!hit) continue;
    const key = `${entry.genre}::${entry.subgenre}`;
    if (seen.has(key)) continue;
    seen.add(key);
    suggestions.push({ genre: entry.genre, subgenre: entry.subgenre });
  }
  return suggestions;
}
