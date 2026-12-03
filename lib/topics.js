// Topics a reader can pick, and the words that place a story into each one.

export const TOPICS = [
  { id: 'politics',      label: 'Politics & Government', words: ['election', 'parliament', 'government', 'minister', 'prime minister', 'president', 'congress', 'senate', 'vote', 'policy', 'mp', 'mpp', 'lok sabha', 'cabinet', 'budget'] },
  { id: 'business',      label: 'Business & Economy',    words: ['economy', 'economic', 'market', 'markets', 'stock', 'shares', 'inflation', 'interest rate', 'bank', 'company', 'trade', 'tariff', 'tariffs', 'jobs', 'rupee', 'dollar', 'profit', 'gdp'] },
  { id: 'technology',    label: 'Technology & AI',       words: ['tech', 'technology', 'ai', 'artificial intelligence', 'software', 'apple', 'google', 'microsoft', 'cyber', 'hacker', 'internet', 'chip', 'chips', 'smartphone', 'app', 'openai'] },
  { id: 'science',       label: 'Science & Space',       words: ['science', 'scientist', 'scientists', 'space', 'nasa', 'research', 'study', 'planet', 'discovery', 'isro', 'telescope'] },
  { id: 'environment',   label: 'Climate & Environment', words: ['climate', 'environment', 'emissions', 'carbon', 'pollution', 'wildlife', 'conservation', 'renewable', 'glacier'] },
  { id: 'weather',       label: 'Weather & Disasters',   words: ['weather', 'storm', 'flood', 'floods', 'heat', 'heatwave', 'snow', 'wildfire', 'wildfires', 'earthquake', 'cyclone', 'hurricane', 'monsoon', 'tornado'] },
  { id: 'health',        label: 'Health & Medicine',     words: ['health', 'hospital', 'doctor', 'doctors', 'disease', 'virus', 'vaccine', 'cancer', 'medical', 'medicine', 'outbreak', 'patients'] },
  { id: 'world',         label: 'World & Conflicts',     words: ['war', 'ukraine', 'gaza', 'israel', 'china', 'russia', 'united nations', 'conflict', 'summit', 'border', 'ceasefire', 'diplomat', 'nato'] },
  { id: 'crime',         label: 'Crime & Safety',        words: ['police', 'arrest', 'arrested', 'murder', 'shooting', 'court', 'charged', 'crime', 'stabbing', 'fraud', 'trial'] },
  { id: 'sports',        label: 'Sports',                words: ['sport', 'sports', 'cricket', 'hockey', 'nhl', 'nba', 'football', 'soccer', 'match', 'league', 'olympic', 'olympics', 'tournament', 'world cup', 'raptors', 'leafs', 'blue jays'] },
  { id: 'entertainment', label: 'Movies, Music & Arts',  words: ['film', 'movie', 'movies', 'music', 'album', 'celebrity', 'awards', 'oscar', 'oscars', 'series', 'actor', 'actress', 'concert', 'festival'] },
  { id: 'education',     label: 'Education & Jobs',      words: ['school', 'schools', 'students', 'university', 'college', 'exam', 'exams', 'teachers', 'education', 'jobs', 'employment'] },
  { id: 'housing',       label: 'Housing & Cost of Living', words: ['housing', 'rent', 'rents', 'mortgage', 'home prices', 'affordable', 'cost of living', 'groceries', 'transit', 'ttc'] },
];

export const TOPIC_IDS = TOPICS.map((t) => t.id);

const compiled = TOPICS.map((t) => ({
  id: t.id,
  re: new RegExp(`\\b(${t.words.map(escapeRe).join('|')})\\b`, 'i'),
}));

function escapeRe(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function topicsFor(text) {
  return compiled.filter((c) => c.re.test(text)).map((c) => c.id);
}

// Lowercase words that carry meaning, for matching the same story across outlets.
const STOP = new Set(('the and for with from that this have has had was were are will would into over after '
  + 'says said say new news more about what when where their they them its it\'s also could should while '
  + 'amid how why who out up down just than then been being here there these those such only other some').split(' '));

export function keywordSet(text) {
  return new Set(
    text.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/)
      .filter((w) => w.length > 2 && !STOP.has(w)),
  );
}

export function overlap(a, b) {
  if (!a.size || !b.size) return 0;
  let common = 0;
  for (const w of a) if (b.has(w)) common++;
  return common / Math.min(a.size, b.size);
}
