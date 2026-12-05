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
  { id: 'personal-finance', label: 'Personal Finance',     words: ['savings', 'saving', 'budgeting', 'debt', 'credit score', 'credit card', 'loan', 'loans', 'mortgage rates', 'retirement', 'emergency fund', 'salary', 'paycheque', 'paycheck', 'bank account'] },
  { id: 'investing',     label: 'Investing & Markets',   words: ['stock', 'stocks', 'shares', 'investors', 'investing', 'investment', 'investments', 'bond', 'bonds', 'index', 'nasdaq', 'dow', 's&p 500', 'etf', 'mutual fund', 'dividend', 'dividends', 'ipo'] },
  { id: 'crypto',        label: 'Crypto & Digital Money', words: ['bitcoin', 'crypto', 'cryptocurrency', 'ethereum', 'blockchain', 'stablecoin', 'digital currency', 'digital currencies', 'token', 'tokens'] },
  { id: 'benefits',      label: 'Taxes & Benefits',      words: ['tax return', 'tax credit', 'tax credits', 'income tax', 'pension', 'pensions', 'benefits', 'social security', 'employment insurance', 'child benefit', 'rebate', 'rebates', 'cpp', 'medicare', 'medicaid'] },
  { id: 'career',        label: 'Careers & Hiring',      words: ['career', 'careers', 'hiring', 'recruiters', 'recruitment', 'job market', 'job offers', 'interview', 'interviews', 'resume', 'promotion', 'promotions', 'skills gap', 'graduates'] },
  { id: 'remote-work',   label: 'Remote & Future of Work', words: ['remote work', 'remote workers', 'work from home', 'hybrid work', 'return to office', 'four-day week', 'workplace', 'workplaces', 'gig economy', 'freelance', 'freelancers', 'self-employed'] },
  { id: 'business-growth', label: 'Entrepreneurship & Small Business', words: ['small business', 'small businesses', 'entrepreneur', 'entrepreneurs', 'entrepreneurship', 'founder', 'founders', 'venture capital', 'funding round', 'seed round', 'funding', 'franchise', 'sme', 'smes'] },
  { id: 'trade',         label: 'Global Trade & Supply Chains', words: ['trade deal', 'trade war', 'exports', 'export', 'imports', 'import', 'supply chain', 'supply chains', 'shipping', 'shipping costs', 'ports', 'port', 'container', 'containers', 'customs'] },
  { id: 'shopping',      label: 'Shopping & E-commerce', words: ['e-commerce', 'ecommerce', 'amazon', 'retailers', 'retail sales', 'shoppers', 'shopping', 'black friday', 'product recall', 'recall', 'refund', 'refunds', 'consumer', 'consumers'] },
  { id: 'scams',         label: 'Scams & Online Safety', words: ['scam', 'scams', 'scammers', 'phishing', 'identity theft', 'privacy', 'data protection', 'personal data', 'deepfake', 'deepfakes', 'ransomware', 'malware', 'password', 'passwords'] },
  { id: 'social-media',  label: 'Social Media & Creators', words: ['social media', 'instagram', 'tiktok', 'youtube', 'youtuber', 'youtubers', 'influencer', 'influencers', 'creators', 'facebook', 'snapchat', 'threads', 'meta platforms', 'platform'] },
  { id: 'gaming',        label: 'Gaming',                words: ['gaming', 'video game', 'video games', 'gamers', 'esports', 'nintendo', 'playstation', 'xbox', 'steam', 'game studio'] },
  { id: 'fitness',       label: 'Fitness & Nutrition',   words: ['fitness', 'workout', 'workouts', 'exercise', 'nutrition', 'diet', 'diets', 'vitamin', 'vitamins', 'sleep', 'obesity', 'running', 'gym'] },
  { id: 'skills',        label: 'Courses & Skills',      words: ['course', 'courses', 'training', 'certification', 'certifications', 'apprenticeship', 'apprenticeships', 'bootcamp', 'online learning', 'skills', 'upskilling', 'literacy'] },
  { id: 'local-gov',     label: 'Local Government',      words: ['city council', 'council', 'mayor', 'city hall', 'municipal', 'municipality', 'zoning', 'bylaw', 'bylaws', 'city budget', 'regional council', 'town hall'] },
  { id: 'pets',          label: 'Pets & Animals',        words: ['pet', 'pets', 'dog', 'dogs', 'cat', 'cats', 'animal shelter', 'animal shelters', 'veterinary', 'vet', 'wildlife'] },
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

// Word matching for the same story across outlets lives in public/select.js (shared with the browser).
export { keywordSet, overlap } from '../public/select.js';
