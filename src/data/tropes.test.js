import { describe, expect, it } from 'vitest';
import {
  buildPlayerBoard,
  CENTER_INDEX,
  DEFAULT_GENERAL_PERCENT,
  DEFAULT_TOTAL_TROPES,
  FREE_SPACE_TEXT,
  GENERAL_PERCENT_OPTIONS,
  GENRES,
  getEligibleTropeTexts,
  pickTropePool,
  SUBGENRES_BY_GENRE,
  TOTAL_TROPES_OPTIONS,
  tropeHasSubgenre,
  TROPES,
} from './tropes.js';
import { SHARED_TROPE_DESCRIPTIONS, SHARED_TROPES } from './sharedTropes.js';
import { EXPANDED_GENRES, EXPANDED_TROPES } from './expandedGenres.js';

describe('GENRES / SUBGENRES_BY_GENRE data integrity', () => {
  it('keeps optional judgments and language tropes documented but out of automatic game and replacement draws', () => {
    const optional = TROPES.filter((trope) => trope.optional);
    expect(optional).toHaveLength(11);
    const texts = new Set(optional.map((trope) => trope.text));
    for (const genre of GENRES) {
      for (const subgenre of SUBGENRES_BY_GENRE[genre.id]) {
        expect(getEligibleTropeTexts(genre.id, subgenre.id).some((text) => texts.has(text))).toBe(false);
      }
    }
    const genres = GENRES.map((genre) => genre.id);
    const selections = genres.flatMap((genre) =>
      SUBGENRES_BY_GENRE[genre]
        .filter((subgenre) => subgenre.id !== 'general')
        .map((subgenre) => ({ genre, subgenre: subgenre.id })),
    );
    const pool = pickTropePool(genres, selections, {}, 60);
    expect(pool).toHaveLength(60);
    expect(pool.some((text) => texts.has(text))).toBe(false);
  });

  it('uses unprefixed scene beats in every expanded general genre pool', () => {
    for (const genre of EXPANDED_GENRES) {
      const general = EXPANDED_TROPES.filter(
        (trope) => trope.genre === genre.id && trope.subgenres.includes('general'),
      );
      expect(general).toHaveLength(40);
      expect(general.some((trope) => trope.text.startsWith(`${genre.label} `))).toBe(false);
      expect(general.map((trope) => trope.text)).toContain('Wrong turn');
      const shared = TROPES.find((trope) => trope.text === 'Wrong turn');
      expect(tropeHasSubgenre(shared, genre.id, 'general')).toBe(true);
    }
  });

  it('preserves meaningful genre words and specific subgenre context', () => {
    const texts = new Set(TROPES.map((trope) => trope.text));
    expect(texts.has('Family dinner turns tense')).toBe(true);
    expect(texts.has('A war hero returns home')).toBe(true);
    expect(texts.has('Pirate wrong turn')).toBe(true);
    expect(texts.has('Music Biopic opening hook')).toBe(true);
  });

  it('has a subgenre list (including "general") for every genre', () => {
    for (const genre of GENRES) {
      const subs = SUBGENRES_BY_GENRE[genre.id];
      expect(subs).toBeDefined();
      expect(subs.some((s) => s.id === 'general')).toBe(true);
    }
  });

  it('has no duplicate trope text entries after consolidation', () => {
    const seen = new Set();
    for (const trope of TROPES) {
      expect(seen.has(trope.text)).toBe(false);
      seen.add(trope.text);
    }
  });

  it('keeps shared tropes as one entry with multiple genre/subgenre memberships', () => {
    const shared = TROPES.find((trope) => trope.text === 'A safehouse is compromised');
    expect(shared).toBeDefined();
    expect(shared.genres).toEqual(expect.arrayContaining(['horror', 'action']));
    expect(tropeHasSubgenre(shared, 'horror', 'zombie')).toBe(true);
    expect(tropeHasSubgenre(shared, 'action', 'general')).toBe(true);
  });

  it('defines each canonical shared trope once with its explanation and memberships', () => {
    const texts = new Set();
    const memberships = new Set();
    for (const shared of SHARED_TROPES) {
      const trope = TROPES.find((candidate) => candidate.text === shared.text);
      expect(texts.has(shared.text), `duplicate shared trope: ${shared.text}`).toBe(false);
      texts.add(shared.text);
      expect(shared.what).toBeTruthy();
      expect(shared.example).toBeTruthy();
      expect(shared.memberships.length).toBeGreaterThan(0);
      expect(trope).toBeDefined();
      for (const [genre, subgenres] of shared.memberships) {
        expect(GENRES.some((candidate) => candidate.id === genre)).toBe(true);
        expect(subgenres.length).toBeGreaterThan(0);
        for (const subgenre of subgenres) {
          const membership = `${shared.text}:${genre}:${subgenre}`;
          expect(memberships.has(membership), `duplicate shared membership: ${membership}`).toBe(false);
          memberships.add(membership);
          expect(SUBGENRES_BY_GENRE[genre].some((candidate) => candidate.id === subgenre)).toBe(true);
          expect(tropeHasSubgenre(trope, genre, subgenre)).toBe(true);
        }
      }
    }
    expect(Object.keys(SHARED_TROPE_DESCRIPTIONS)).toHaveLength(SHARED_TROPES.length);
  });

  it('has every genre referenced by at least one trope, and every trope genre membership is known', () => {
    const validGenres = new Set(GENRES.map((g) => g.id));
    const referencedGenres = new Set();
    for (const trope of TROPES) {
      expect(validGenres.has(trope.genre)).toBe(true);
      for (const genre of trope.genres) {
        expect(validGenres.has(genre)).toBe(true);
        referencedGenres.add(genre);
      }
    }
    expect(referencedGenres).toEqual(validGenres);
  });

  it('has at least 40 tropes for every subgenre (including "general") of every genre', () => {
    for (const genre of GENRES) {
      for (const sub of SUBGENRES_BY_GENRE[genre.id]) {
        const count = TROPES.filter((tr) => !tr.optional && tropeHasSubgenre(tr, genre.id, sub.id)).length;
        expect(count, `${genre.id}/${sub.id} should have >=40 tropes`).toBeGreaterThanOrEqual(40);
      }
    }
  });

  it('includes the requested TV subgenres with full trope pools', () => {
    const requested = ['cooking', 'dating', 'game-show', 'medical'];
    const tvSubgenres = new Set(SUBGENRES_BY_GENRE.tv.map((subgenre) => subgenre.id));

    for (const subgenre of requested) {
      expect(tvSubgenres.has(subgenre)).toBe(true);
      const count = TROPES.filter((trope) => tropeHasSubgenre(trope, 'tv', subgenre)).length;
      expect(count, `tv/${subgenre} should have >=40 tropes`).toBeGreaterThanOrEqual(40);
    }
  });

  it('includes major holiday movie subgenres with curated holiday tropes', () => {
    const subgenres = new Set(SUBGENRES_BY_GENRE.holiday.map((subgenre) => subgenre.id));
    for (const id of [
      'christmas',
      'halloween',
      'valentines-day',
      'new-years-eve',
      'thanksgiving',
      'easter',
      'st-patricks-day',
      'hanukkah',
      'independence-day',
      'lunar-new-year',
    ]) {
      expect(subgenres.has(id)).toBe(true);
    }

    expect(
      TROPES.some(
        (trope) => trope.text === 'Santa is spotted in person' && tropeHasSubgenre(trope, 'holiday', 'christmas'),
      ),
    ).toBe(true);
    expect(
      TROPES.some(
        (trope) => trope.text === 'Trick-or-treaters arrive early' && tropeHasSubgenre(trope, 'holiday', 'halloween'),
      ),
    ).toBe(true);
  });
});

describe('getEligibleTropeTexts', () => {
  it('returns the union of general and the specific subgenre for that genre', () => {
    const texts = getEligibleTropeTexts('horror', 'slasher');
    const expectedCount = TROPES.filter(
      (tr) => !tr.optional && (tropeHasSubgenre(tr, 'horror', 'general') || tropeHasSubgenre(tr, 'horror', 'slasher')),
    ).length;
    expect(texts).toHaveLength(expectedCount);
  });

  it('returns only general tropes when the subgenre does not match anything', () => {
    const texts = getEligibleTropeTexts('horror', 'not-a-real-subgenre');
    const generalCount = TROPES.filter((tr) => !tr.optional && tropeHasSubgenre(tr, 'horror', 'general')).length;
    expect(texts).toHaveLength(generalCount);
  });

  it('never mixes tropes from a different genre', () => {
    const texts = getEligibleTropeTexts('comedy', 'rom-com');
    const comedyTexts = new Set(TROPES.filter((tr) => tr.subgenresByGenre?.comedy).map((tr) => tr.text));
    for (const text of texts) {
      expect(comedyTexts.has(text)).toBe(true);
    }
  });
});

describe('pickTropePool', () => {
  it('returns exactly totalTropes unique entries for a single genre', () => {
    const pool = pickTropePool(['horror'], [], { horror: DEFAULT_GENERAL_PERCENT }, 40);
    expect(pool).toHaveLength(40);
    expect(new Set(pool).size).toBe(40);
  });

  it('respects a 0%/100% general split across two genres', () => {
    const genres = ['horror', 'comedy'];
    const subgenreSelections = [{ genre: 'horror', subgenre: 'slasher' }];
    const generalPercents = { horror: 0, comedy: 100 };
    const pool = pickTropePool(genres, subgenreSelections, generalPercents, 40);
    expect(pool).toHaveLength(40);

    // A handful of tropes are tagged with both 'general' and a specific subgenre, so a
    // trope picked via the specific pool can legitimately also carry the 'general' tag.
    // What must never happen is drawing a trope that is *only* tagged 'general'.
    const horrorGeneralOnlyTexts = new Set(
      TROPES.filter((tr) => {
        const subgenres = tr.subgenresByGenre?.horror || [];
        return subgenres.length === 1 && subgenres[0] === 'general' && !tropeHasSubgenre(tr, 'comedy', 'general');
      }).map((tr) => tr.text),
    );
    const comedyGeneralTexts = new Set(
      TROPES.filter((tr) => tropeHasSubgenre(tr, 'comedy', 'general')).map((tr) => tr.text),
    );
    const horrorSpecificTexts = new Set(
      TROPES.filter((trope) => !trope.optional && tropeHasSubgenre(trope, 'horror', 'slasher')).map(
        (trope) => trope.text,
      ),
    );

    // Horror at 0% general should never draw a horror-only general trope.
    // Shared Horror/Comedy tropes can still be selected from Comedy's allocation.
    expect(pool.every((text) => !horrorGeneralOnlyTexts.has(text))).toBe(true);
    // Shared entries may come from Horror's selected pool, not Comedy's allocation.
    expect(pool.every((text) => comedyGeneralTexts.has(text) || horrorSpecificTexts.has(text))).toBe(true);
  });

  it('splits the total as evenly as possible across multiple genres', () => {
    const pool = pickTropePool(
      ['horror', 'comedy', 'action'],
      [],
      { horror: DEFAULT_GENERAL_PERCENT, comedy: DEFAULT_GENERAL_PERCENT, action: DEFAULT_GENERAL_PERCENT },
      30,
    );
    expect(pool).toHaveLength(30);
  });

  it('does not pull a selected subgenre into another genre allocation', () => {
    const pool = pickTropePool(
      ['horror', 'adventure'],
      [{ genre: 'adventure', subgenre: 'pirate' }],
      { horror: 0, adventure: 0 },
      40,
    );
    const horrorGeneralTexts = new Set(
      TROPES.filter((tr) => tropeHasSubgenre(tr, 'horror', 'general')).map((tr) => tr.text),
    );
    const adventurePirateTexts = new Set(
      TROPES.filter((tr) => tropeHasSubgenre(tr, 'adventure', 'pirate')).map((tr) => tr.text),
    );
    expect(pool.some((text) => horrorGeneralTexts.has(text))).toBe(true);
    expect(pool.some((text) => adventurePirateTexts.has(text))).toBe(true);
  });

  it('gracefully degrades below totalTropes only if the combined pool is smaller than requested', () => {
    // Every genre has hundreds of tropes, so a small ask should always be met exactly.
    const pool = pickTropePool(['horror'], [], { horror: DEFAULT_GENERAL_PERCENT }, 25);
    expect(pool).toHaveLength(25);
  });

  it('accepts every documented TOTAL_TROPES_OPTIONS value across multiple genres', () => {
    // A single genre's general-only pool can be smaller than the largest option, so
    // spread the ask across three genres, which always have plenty combined.
    for (const total of TOTAL_TROPES_OPTIONS) {
      const pool = pickTropePool(
        ['horror', 'comedy', 'action'],
        [],
        { horror: DEFAULT_GENERAL_PERCENT, comedy: DEFAULT_GENERAL_PERCENT, action: DEFAULT_GENERAL_PERCENT },
        total,
      );
      expect(pool).toHaveLength(total);
    }
  });

  it('accepts every documented GENERAL_PERCENT_OPTIONS value without throwing', () => {
    for (const pct of GENERAL_PERCENT_OPTIONS) {
      expect(() =>
        pickTropePool(['horror'], [{ genre: 'horror', subgenre: 'slasher' }], { horror: pct }, 40),
      ).not.toThrow();
    }
  });

  it('defaults to DEFAULT_TOTAL_TROPES-sized pools being achievable for every genre alone', () => {
    for (const genre of GENRES) {
      const pool = pickTropePool([genre.id], [], { [genre.id]: DEFAULT_GENERAL_PERCENT }, DEFAULT_TOTAL_TROPES);
      expect(pool).toHaveLength(DEFAULT_TOTAL_TROPES);
    }
  });
});

describe('buildPlayerBoard', () => {
  const pool = pickTropePool(['horror'], [], { horror: DEFAULT_GENERAL_PERCENT }, 40);

  it('returns 25 entries without a free space', () => {
    const board = buildPlayerBoard(pool, false);
    expect(board).toHaveLength(25);
    expect(board.every((text) => typeof text === 'string')).toBe(true);
  });

  it('returns 25 entries with the center forced to FREE_SPACE_TEXT when useFreeSpace is true', () => {
    const board = buildPlayerBoard(pool, true);
    expect(board).toHaveLength(25);
    expect(board[CENTER_INDEX]).toBe(FREE_SPACE_TEXT);
    // Every other cell should be a real trope, not the free-space text.
    const others = board.filter((_, i) => i !== CENTER_INDEX);
    expect(others.every((text) => text !== FREE_SPACE_TEXT)).toBe(true);
  });

  it('never duplicates a trope on the same board', () => {
    const board = buildPlayerBoard(pool, false);
    expect(new Set(board).size).toBe(board.length);
  });
});
