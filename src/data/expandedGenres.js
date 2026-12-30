// Additional broad movie/TV genre coverage, kept separate from the hand-curated
// original pools so the main tropes.js file stays readable. Each genre and each
// listed sub-genre receives the same 40 reusable scene beats with optional sub-genre
// context, which guarantees every new pool is large enough for board generation
// and every generated trope has a matching explanation/example.
import { HOLIDAY_GENERAL_TROPES, HOLIDAY_TROPES_BY_SUBGENRE } from './holidayContent.js';
import { EXPANDED_GENRES, EXPANDED_SUBGENRES_BY_GENRE } from './tropeSettings.js';
export { EXPANDED_GENRES } from './tropeSettings.js';

const BEATS = [
  {
    text: 'opening hook',
    what: 'the story quickly shows the promise of this kind of title',
    example: 'The first scene establishes the core appeal before the main plot settles in',
  },
  {
    text: 'mentor warning',
    what: 'an experienced figure warns the lead about what this world demands',
    example: 'A veteran explains the risk and the newcomer ignores only half of it',
  },
  {
    text: 'impossible deadline',
    what: 'the characters have too little time to do something important',
    example: 'A clock, event, or public commitment forces everyone to act immediately',
  },
  {
    text: 'secret map',
    what: 'a diagram, clue, plan, or route changes what the characters know',
    example: 'Someone unfolds a marked-up page and realizes where they have to go next',
  },
  {
    text: 'old rivalry',
    what: 'past competition or resentment resurfaces at the worst moment',
    example: 'Two people who need each other keep arguing about what happened years ago',
  },
  {
    text: 'risky shortcut',
    what: 'someone chooses the fast dangerous route over the sensible one',
    example: 'The safer plan is abandoned because there is no time left',
  },
  {
    text: 'last supplies',
    what: 'a limited resource creates pressure on the group',
    example: 'The remaining food, fuel, money, or patience is counted out loud',
  },
  {
    text: 'hidden clue',
    what: 'a small detail reveals what is really happening',
    example: 'A background object suddenly matters once someone looks closer',
  },
  {
    text: 'public setback',
    what: 'a failure happens where everyone can see it',
    example: 'The big moment goes wrong in front of the exact crowd that matters',
  },
  {
    text: 'private doubt',
    what: 'a character admits they may not be able to finish the journey',
    example: 'Someone steps away from the group and says the quiet part out loud',
  },
  {
    text: 'team argument',
    what: 'the group splits over what to do next',
    example: 'A practical disagreement turns personal before anyone makes a decision',
  },
  {
    text: 'narrow escape',
    what: 'the characters barely get away from immediate danger or embarrassment',
    example: 'A door closes, a vehicle leaves, or a crowd shifts at the last possible second',
  },
  {
    text: 'unexpected ally',
    what: 'help arrives from someone the characters did not trust or notice',
    example: 'A person written off earlier quietly provides the thing everyone needs',
  },
  {
    text: 'broken promise',
    what: 'someone fails to keep a commitment and the consequences spread',
    example: 'A promise made in private becomes impossible to hide in public',
  },
  {
    text: 'midpoint reveal',
    what: 'new information changes the direction of the story halfway through',
    example: 'The plan still exists, but the reason for it is suddenly different',
  },
  {
    text: 'training attempt',
    what: 'a skill is practiced before it matters for real',
    example: 'The first try is clumsy, but one detail clearly gets better',
  },
  {
    text: 'wrong turn',
    what: 'a choice of direction or strategy makes everything worse',
    example: 'Someone insists they know the way, then immediately proves they do not',
  },
  {
    text: 'crossing danger',
    what: 'the characters must pass through a place where turning back is impossible',
    example: 'Everyone commits to the crossing before seeing how bad it is',
  },
  {
    text: 'lost signal',
    what: 'communication fails when the group most needs outside help',
    example: 'The call, broadcast, headset, or connection drops at the worst possible moment',
  },
  {
    text: 'storm delay',
    what: 'weather or bad conditions force an unwanted pause',
    example: 'The group watches the conditions worsen while the deadline keeps moving closer',
  },
  {
    text: 'legend explained',
    what: 'someone explains the history or myth behind the current problem',
    example: 'A story everyone dismissed starts matching the evidence in front of them',
  },
  {
    text: 'enemy trap',
    what: 'the opposition predicts what the leads will do',
    example: 'The obvious safe move turns out to be exactly what someone wanted',
  },
  {
    text: 'decoy plan',
    what: 'one plan is used to distract from the real one',
    example: 'The noisy mistake is revealed to have been intentional all along',
  },
  {
    text: 'high-stakes bet',
    what: 'someone risks reputation, safety, or relationships on a single outcome',
    example: 'The character commits before knowing whether anyone else will back them',
  },
  {
    text: 'quiet farewell',
    what: 'a goodbye lands softly before the story moves on',
    example: 'Two characters share a few words while everyone else is already leaving',
  },
  {
    text: 'final route',
    what: 'the last path forward is chosen with no easy backup',
    example: 'A map is folded away and the group commits to one remaining option',
  },
  {
    text: 'hidden passage',
    what: 'a way through appears where no one expected one',
    example: 'A wall, door, service route, or backstage path opens into a new possibility',
  },
  {
    text: 'tool failure',
    what: 'equipment breaks or underperforms right when it matters',
    example: 'The device works during practice and fails in the real moment',
  },
  {
    text: 'close rescue',
    what: 'someone is saved with almost no time to spare',
    example: 'A hand grabs a sleeve just before the situation becomes irreversible',
  },
  {
    text: 'double cross',
    what: 'a trusted person reveals a competing agenda',
    example: 'The helper turns out to have been steering the group toward their own goal',
  },
  {
    text: 'moral choice',
    what: 'the lead must choose between winning and doing the right thing',
    example: 'The easy victory is available, but taking it would betray someone vulnerable',
  },
  {
    text: 'race home',
    what: 'characters rush back to protect what they left behind',
    example: 'A realization sends everyone sprinting back the way they came',
  },
  {
    text: 'villain offer',
    what: 'an opponent offers a tempting way out',
    example: 'The deal would solve one problem while creating a much worse one',
  },
  {
    text: 'last-minute repair',
    what: 'something broken is fixed just before it becomes useless',
    example: 'The repair finally catches as everyone is already shouting to leave',
  },
  {
    text: 'crowd reaction',
    what: 'bystanders respond in a way that raises the pressure',
    example: 'The room goes silent, erupts, or turns against the lead all at once',
  },
  {
    text: 'emotional confession',
    what: 'a character admits the feeling or truth they have avoided',
    example: 'The practical conversation becomes personal before anyone can stop it',
  },
  {
    text: 'climactic reversal',
    what: 'the expected ending turns sharply in another direction',
    example: 'The apparent loss becomes a win because of something planted earlier',
  },
  {
    text: 'costly victory',
    what: 'the goal is achieved, but not without a meaningful loss',
    example: 'Everyone gets what they came for and still has to sit with the price',
  },
  {
    text: 'aftermath silence',
    what: 'the story pauses after the chaos to let the result sink in',
    example: 'Nobody speaks for a moment after the dust settles',
  },
  {
    text: 'future tease',
    what: 'the ending hints that the story world keeps going',
    example: 'A small unresolved detail suggests this was not the final chapter',
  },
];

const contextByKey = new Map();
for (const genre of EXPANDED_GENRES) {
  contextByKey.set(`${genre.id}:general`, '');
  for (const subgenre of EXPANDED_SUBGENRES_BY_GENRE[genre.id].filter((s) => s.id !== 'general')) {
    contextByKey.set(`${genre.id}:${subgenre.id}`, subgenre.label);
  }
}

function tropeText(context, beat) {
  return context ? `${context} ${beat.text}` : `${beat.text.charAt(0).toUpperCase()}${beat.text.slice(1)}`;
}

export const EXPANDED_TROPES = [];
export const EXPANDED_DESCRIPTIONS = {};

for (const [key, context] of contextByKey) {
  const [genre, subgenre] = key.split(':');
  if (genre === 'holiday') {
    const specific = HOLIDAY_TROPES_BY_SUBGENRE[subgenre] || [];
    const contextual = BEATS.slice(0, 40 - specific.length).map((beat) => ({
      text: tropeText(context, beat),
      what: `A ${context.toLowerCase()} movie beat where ${beat.what}.`,
      example: `${beat.example} in a ${context.toLowerCase()} scene.`,
    }));
    const holidayBeats = subgenre === 'general' ? HOLIDAY_GENERAL_TROPES : [...contextual, ...specific];
    for (const beat of holidayBeats) {
      EXPANDED_TROPES.push({ text: beat.text, genre, subgenres: [subgenre] });
      EXPANDED_DESCRIPTIONS[beat.text] = { what: beat.what, example: beat.example };
    }
    continue;
  }
  for (const beat of BEATS) {
    const text = tropeText(context, beat);
    EXPANDED_TROPES.push({ text, genre, subgenres: [subgenre] });
    EXPANDED_DESCRIPTIONS[text] = {
      what: context ? `A ${context.toLowerCase()} beat where ${beat.what}.` : `A scene where ${beat.what}.`,
      example: context ? `${beat.example} in a ${context.toLowerCase()} scene.` : `${beat.example}.`,
    };
  }
}
