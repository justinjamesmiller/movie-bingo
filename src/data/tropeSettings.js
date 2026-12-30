const HOLIDAY_SUBGENRES = [
  { id: 'christmas', label: 'Christmas' },
  { id: 'halloween', label: 'Halloween' },
  { id: 'valentines-day', label: "Valentine's Day" },
  { id: 'new-years-eve', label: "New Year's Eve / Day" },
  { id: 'thanksgiving', label: 'Thanksgiving' },
  { id: 'easter', label: 'Easter' },
  { id: 'st-patricks-day', label: "St. Patrick's Day" },
  { id: 'hanukkah', label: 'Hanukkah' },
  { id: 'independence-day', label: 'Independence Day / Fourth of July' },
  { id: 'lunar-new-year', label: 'Lunar New Year' },
];

export const EXPANDED_GENRES = [
  { id: 'adventure', label: 'Adventure' },
  { id: 'animation', label: 'Animation' },
  { id: 'biography', label: 'Biography' },
  { id: 'family', label: 'Family' },
  { id: 'holiday', label: 'Holiday' },
  { id: 'history', label: 'History' },
  { id: 'music', label: 'Music' },
  { id: 'musical', label: 'Musical' },
  { id: 'sport', label: 'Sport' },
  { id: 'war', label: 'War' },
  { id: 'western', label: 'Western' },
  { id: 'tv', label: 'TV / Unscripted' },
];

export const EXPANDED_SUBGENRES_BY_GENRE = {
  adventure: [
    { id: 'general', label: 'Classic / Mixed Adventure' },
    { id: 'pirate', label: 'Pirate' },
    { id: 'treasure-hunt', label: 'Treasure Hunt' },
    { id: 'survival', label: 'Survival' },
    { id: 'adventure-epic', label: 'Adventure Epic' },
  ],
  animation: [
    { id: 'general', label: 'Classic / Mixed Animation' },
    { id: 'computer-animation', label: 'Computer Animation' },
    { id: 'stop-motion', label: 'Stop-Motion' },
    { id: 'anime', label: 'Anime' },
    { id: 'adult-animation', label: 'Adult Animation' },
  ],
  biography: [
    { id: 'general', label: 'Classic / Mixed Biography' },
    { id: 'music-biopic', label: 'Music Biopic' },
    { id: 'sports-biopic', label: 'Sports Biopic' },
    { id: 'political-biopic', label: 'Political Biopic' },
    { id: 'artist-biopic', label: 'Artist Biopic' },
  ],
  family: [
    { id: 'general', label: 'Classic / Mixed Family' },
    { id: 'family-comedy', label: 'Family Comedy' },
    { id: 'family-adventure', label: 'Family Adventure' },
    { id: 'children-fantasy', label: "Children's Fantasy" },
    { id: 'family-animation', label: 'Family Animation' },
  ],
  holiday: [{ id: 'general', label: 'Mixed Holiday Movies' }, ...HOLIDAY_SUBGENRES],
  history: [
    { id: 'general', label: 'Classic / Mixed History' },
    { id: 'historical-drama', label: 'Historical Drama' },
    { id: 'historical-epic', label: 'Historical Epic' },
    { id: 'historical-romance', label: 'Historical Romance' },
    { id: 'historical-adventure', label: 'Historical Adventure' },
  ],
  music: [
    { id: 'general', label: 'Classic / Mixed Music' },
    { id: 'music-documentary', label: 'Music Documentary' },
    { id: 'concert-film', label: 'Concert Film' },
    { id: 'music-biopic', label: 'Music Career Biopic' },
    { id: 'music-industry', label: 'Music Industry' },
  ],
  musical: [
    { id: 'general', label: 'Classic / Mixed Musical' },
    { id: 'musical-comedy', label: 'Musical Comedy' },
    { id: 'musical-drama', label: 'Musical Drama' },
    { id: 'animated-musical', label: 'Animated Musical' },
    { id: 'jukebox-musical', label: 'Jukebox Musical' },
  ],
  sport: [
    { id: 'general', label: 'Classic / Mixed Sport' },
    { id: 'sports-drama', label: 'Sports Drama' },
    { id: 'sports-comedy', label: 'Sports Comedy' },
    { id: 'underdog-story', label: 'Underdog Story' },
    { id: 'racing', label: 'Racing' },
  ],
  war: [
    { id: 'general', label: 'Classic / Mixed War' },
    { id: 'combat', label: 'Combat Film' },
    { id: 'anti-war', label: 'Anti-War' },
    { id: 'war-drama', label: 'War Drama' },
    { id: 'prisoner-of-war', label: 'Prisoner-of-War' },
  ],
  western: [
    { id: 'general', label: 'Classic / Mixed Western' },
    { id: 'classic-western', label: 'Classic Western' },
    { id: 'revisionist-western', label: 'Revisionist Western' },
    { id: 'modern-western', label: 'Modern Western' },
    { id: 'space-western', label: 'Space Western' },
  ],
  tv: [
    { id: 'general', label: 'Classic / Mixed TV' },
    { id: 'reality-tv', label: 'Reality TV' },
    { id: 'cooking', label: 'Cooking' },
    { id: 'dating', label: 'Dating' },
    { id: 'game-show', label: 'Game Show' },
    { id: 'medical', label: 'Medical' },
    { id: 'talk-show', label: 'Talk Show' },
    { id: 'news-magazine', label: 'News Magazine' },
    { id: 'home-renovation', label: 'Home Renovation' },
    { id: 'talent-competition', label: 'Talent Competition' },
    { id: 'travel', label: 'Travel' },
    { id: 'lifestyle', label: 'Lifestyle' },
    { id: 'docuseries', label: 'Docuseries' },
  ],
};

export const GENRES = [
  { id: 'horror', label: 'Horror' },
  { id: 'comedy', label: 'Comedy' },
  { id: 'action', label: 'Action' },
  { id: 'sci-fi', label: 'Sci-Fi' },
  { id: 'fantasy', label: 'Fantasy' },
  { id: 'thriller', label: 'Thriller / Crime' },
  { id: 'romance', label: 'Romance' },
  { id: 'drama', label: 'Drama' },
  { id: 'documentary', label: 'Documentary' },
  ...EXPANDED_GENRES,
];

export const SUBGENRES_BY_GENRE = {
  horror: [
    { id: 'general', label: 'Classic / Mixed Horror' },
    { id: 'slasher', label: 'Slasher' },
    { id: 'supernatural', label: 'Supernatural / Haunted House' },
    { id: 'zombie', label: 'Zombie / Outbreak' },
    { id: 'found-footage', label: 'Found Footage' },
    { id: 'psychological', label: 'Psychological' },
    { id: 'creature', label: 'Creature Feature / Monster' },
  ],
  comedy: [
    { id: 'general', label: 'Classic / Mixed Comedy' },
    { id: 'rom-com', label: 'Romantic Comedy' },
    { id: 'workplace', label: 'Workplace' },
    { id: 'spoof-parody', label: 'Spoof / Parody' },
    { id: 'buddy-comedy', label: 'Buddy Comedy' },
  ],
  action: [
    { id: 'general', label: 'Classic / Mixed Action' },
    { id: 'heist', label: 'Heist' },
    { id: 'spy-espionage', label: 'Spy / Espionage' },
    { id: 'martial-arts', label: 'Martial Arts' },
    { id: 'disaster', label: 'Disaster' },
  ],
  'sci-fi': [
    { id: 'general', label: 'Classic / Mixed Sci-Fi' },
    { id: 'space-opera', label: 'Space Opera' },
    { id: 'dystopian', label: 'Dystopian' },
  ],
  fantasy: [
    { id: 'general', label: 'Classic / Mixed Fantasy' },
    { id: 'epic-fantasy', label: 'Epic Fantasy' },
    { id: 'fairy-tale', label: 'Fairy Tale' },
  ],
  thriller: [
    { id: 'general', label: 'Classic / Mixed Thriller' },
    { id: 'mystery-whodunit', label: 'Mystery / Whodunit' },
    { id: 'noir-crime', label: 'Noir / Crime' },
  ],
  romance: [
    { id: 'general', label: 'Classic / Mixed Romance' },
    { id: 'period-romance', label: 'Period Romance' },
    { id: 'romantic-drama', label: 'Romantic Drama' },
  ],
  drama: [
    { id: 'general', label: 'Classic / Mixed Drama' },
    { id: 'legal', label: 'Legal / Courtroom' },
    { id: 'family-drama', label: 'Family Drama' },
  ],
  documentary: [
    { id: 'general', label: 'Classic / Mixed Documentary' },
    { id: 'true-crime', label: 'True Crime' },
    { id: 'nature', label: 'Nature & Wildlife' },
  ],
  ...EXPANDED_SUBGENRES_BY_GENRE,
};

export const CENTER_INDEX = 12; // middle of a 5x5 grid (0-indexed)
export const FREE_SPACE_TEXT = 'FREE SPACE';

// Host-configurable slider steps for the general/specific trope mix.
export const GENERAL_PERCENT_OPTIONS = [0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100];
export const DEFAULT_GENERAL_PERCENT = 50;

// Smaller shared pools mean more overlap between players' boards.
export const TOTAL_TROPES_OPTIONS = [25, 30, 35, 40, 50, 60];
export const DEFAULT_TOTAL_TROPES = 40;
export const TROPE_DIFFICULTIES = [
  { label: 'Simplest', totalTropes: 25 },
  { label: 'Easy', totalTropes: 30 },
  { label: 'Medium', totalTropes: 40 },
  { label: 'Hard', totalTropes: 50 },
  { label: 'Extreme', totalTropes: 60 },
];
