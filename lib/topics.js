// Categories a reader can pick, and the words that place a story into each one.
// "top" (Must-know headlines) is not a word match: it means the story was confirmed by 2+ trusted outlets.

export const MUST_KNOW = { id: 'top', label: 'Must-know headlines' };

export const TOPICS = [
  { id: 'politics',      label: 'Politics & Elections',  words: ['election', 'elections', 'parliament', 'government', 'minister', 'premier', 'prime minister', 'president', 'congress', 'senate', 'lawmakers', 'vote', 'votes', 'cabinet', 'opposition', 'campaign', 'mp', 'mpp', 'lok sabha', 'governor'] },
  { id: 'law',           label: 'Law & Courts',          words: ['court', 'courts', 'judge', 'supreme court', 'ruling', 'verdict', 'lawsuit', 'appeal', 'legal', 'constitution', 'tribunal'] },
  { id: 'crime',         label: 'Crime & Police',        words: ['police', 'arrest', 'arrested', 'murder', 'shooting', 'stabbing', 'charged', 'crime', 'fraud', 'trial', 'theft', 'robbery', 'suspect', 'kidnapping'] },
  { id: 'world',         label: 'World & Diplomacy',     words: ['summit', 'diplomat', 'diplomacy', 'united nations', 'treaty', 'sanctions', 'foreign minister', 'embassy', 'g7', 'g20', 'nato'] },
  { id: 'conflict',      label: 'Conflict & Security',   words: ['war', 'ceasefire', 'troops', 'military', 'army', 'missile', 'missiles', 'airstrike', 'attack', 'attacks', 'terror', 'terrorist', 'hostages', 'drone', 'drones', 'defence', 'defense'] },
  { id: 'economy',       label: 'Economy & Money',       words: ['economy', 'economic', 'inflation', 'interest rate', 'interest rates', 'gdp', 'recession', 'rupee', 'dollar', 'tariff', 'tariffs', 'budget', 'deficit', 'tax', 'taxes', 'central bank', 'bank of canada', 'federal reserve', 'stock market', 'markets'] },
  { id: 'business',      label: 'Business & Companies',  words: ['company', 'companies', 'merger', 'acquisition', 'earnings', 'profit', 'profits', 'ceo', 'startup', 'startups', 'factory', 'retail', 'layoffs', 'bankruptcy', 'shareholders'] },
  { id: 'jobs',          label: 'Jobs & Labour',         words: ['jobs', 'job', 'employment', 'unemployment', 'workers', 'union', 'strike', 'wages', 'minimum wage', 'layoff', 'hiring'] },
  { id: 'housing',       label: 'Housing & Rent',        words: ['housing', 'rent', 'rents', 'mortgage', 'home prices', 'homes', 'homebuyers', 'affordable', 'condo', 'landlord', 'landlords', 'tenants'] },
  { id: 'cost-of-living', label: 'Cost of Living',       words: ['cost of living', 'groceries', 'grocery', 'food prices', 'gas prices', 'fuel prices', 'electricity bills', 'affordability'] },
  { id: 'technology',    label: 'Technology',            words: ['tech', 'technology', 'software', 'smartphone', 'smartphones', 'apple', 'google', 'microsoft', 'internet', 'gadget', 'gadgets', 'cyber', 'hacker', 'hackers', 'data breach'] },
  { id: 'ai',            label: 'AI & Robotics',         words: ['ai', 'artificial intelligence', 'openai', 'chatbot', 'chatbots', 'machine learning', 'robot', 'robots', 'robotics', 'generative', 'large language model'] },
  { id: 'science',       label: 'Science & Discovery',   words: ['science', 'scientist', 'scientists', 'research', 'study', 'studies', 'discovery', 'discovered', 'experiment', 'physics', 'biology', 'archaeology', 'fossil', 'fossils'] },
  { id: 'space',         label: 'Space',                 words: ['space', 'nasa', 'isro', 'rocket', 'rockets', 'satellite', 'satellites', 'planet', 'planets', 'moon', 'mars', 'telescope', 'astronaut', 'astronauts', 'orbit', 'spacex'] },
  { id: 'health',        label: 'Health & Medicine',     words: ['health', 'hospital', 'hospitals', 'doctor', 'doctors', 'disease', 'virus', 'vaccine', 'vaccines', 'cancer', 'medical', 'medicine', 'outbreak', 'patients', 'nurses', 'drug', 'drugs', 'mental health'] },
  { id: 'environment',   label: 'Climate & Environment', words: ['climate', 'environment', 'emissions', 'carbon', 'pollution', 'wildlife', 'conservation', 'biodiversity', 'deforestation', 'glacier', 'glaciers', 'plastic', 'recycling'] },
  { id: 'weather',       label: 'Weather & Disasters',   words: ['weather', 'storm', 'storms', 'flood', 'floods', 'flooding', 'heatwave', 'snow', 'wildfire', 'wildfires', 'earthquake', 'cyclone', 'hurricane', 'monsoon', 'tornado', 'landslide', 'forecast', 'evacuation'] },
  { id: 'energy',        label: 'Energy & Oil',          words: ['energy', 'oil', 'pipeline', 'pipelines', 'electricity', 'power grid', 'nuclear', 'solar', 'wind power', 'renewable', 'renewables', 'opec'] },
  { id: 'transport',     label: 'Transport & Cars',      words: ['transit', 'ttc', 'subway', 'train', 'trains', 'railway', 'flight', 'flights', 'airline', 'airport', 'airlines', 'cars', 'electric vehicle', 'electric vehicles', 'traffic', 'bus', 'buses', 'highway'] },
  { id: 'sports',        label: 'Sports',                words: ['sport', 'sports', 'cricket', 'hockey', 'nhl', 'nba', 'football', 'soccer', 'tennis', 'golf', 'league', 'olympic', 'olympics', 'tournament', 'world cup', 'championship', 'raptors', 'leafs', 'blue jays', 'ipl'] },
  { id: 'entertainment', label: 'Movies & TV',           words: ['film', 'films', 'movie', 'movies', 'series', 'actor', 'actress', 'oscar', 'oscars', 'box office', 'netflix', 'streaming', 'bollywood', 'hollywood', 'tv show', 'celebrity', 'celebrities'] },
  { id: 'arts',          label: 'Music, Arts & Culture', words: ['music', 'album', 'albums', 'concert', 'concerts', 'festival', 'festivals', 'museum', 'exhibition', 'theatre', 'theater', 'author', 'literature', 'artist', 'artists'] },
  { id: 'education',     label: 'Education',             words: ['school', 'schools', 'students', 'student', 'university', 'universities', 'college', 'exam', 'exams', 'teachers', 'teacher', 'education', 'curriculum', 'tuition'] },
  { id: 'food',          label: 'Food & Farming',        words: ['food', 'farm', 'farms', 'farmers', 'agriculture', 'crops', 'harvest', 'restaurant', 'restaurants', 'recipe', 'drought'] },
  { id: 'immigration',   label: 'Immigration',           words: ['immigration', 'immigrants', 'immigrant', 'refugee', 'refugees', 'migrants', 'migrant', 'asylum', 'visa', 'visas', 'deportation', 'deport'] },
  { id: 'rights',        label: 'Rights & Society',      words: ['rights', 'human rights', 'protest', 'protests', 'protesters', 'discrimination', 'equality', 'gender', 'lgbtq', 'racism', 'free speech', 'indigenous', 'religion', 'religious', 'temple', 'church', 'mosque'] },
  { id: 'lifestyle',     label: 'Travel & Lifestyle',    words: ['travel', 'tourism', 'tourists', 'vacation', 'hotel', 'hotels', 'lifestyle', 'wellness', 'fitness', 'parenting', 'relationships'] },
];

export const TOPIC_IDS = [MUST_KNOW.id, ...TOPICS.map((t) => t.id)];

const compiled = TOPICS.map((t) => ({
  id: t.id,
  re: new RegExp(`\\b(${t.words.map(escapeRe).join('|')})\\b`, 'i'),
}));

function escapeRe(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// Topic ids for a story's text. "top" is decided from the number of outlets, not from words.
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
