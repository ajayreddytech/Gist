// Trusted news sources. Gist only ever reads from this list.
// Add a feed by giving it an RSS/Atom URL, a name, a trust reason and the country/region tags it belongs to.
// Each story is also placed in regions by the words in its headline (see regions.js).
//
// No list can guarantee every story is true, so Gist cross-checks: a story reported by
// several independent outlets is marked "Confirmed by N outlets" and ranks higher.

const PUBLIC_BROADCASTER = 'Public broadcaster with published journalism standards and corrections policy.';
const NEWSPAPER = 'Established newspaper with published standards and a corrections policy.';
const HINDU = 'Long-established national newspaper with a formal readers\x27 editor and corrections page.';
const BROADCASTER = 'Established broadcaster with published editorial standards.';

const RAW_SOURCES = [
  // ---- Canada ----
  { id: 'cbc-top',       name: 'CBC News',          regions: ['canada'], url: 'https://www.cbc.ca/webfeed/rss/rss-topstories', front: true, trust: PUBLIC_BROADCASTER },
  { id: 'cbc-canada',    name: 'CBC News',          regions: ['canada'], url: 'https://www.cbc.ca/webfeed/rss/rss-canada', trust: PUBLIC_BROADCASTER },
  { id: 'cbc-business',  name: 'CBC News',          regions: ['canada'], url: 'https://www.cbc.ca/webfeed/rss/rss-business', trust: PUBLIC_BROADCASTER },
  { id: 'globe-canada',  name: 'The Globe and Mail', regions: ['canada'], url: 'https://www.theglobeandmail.com/arc/outboundfeeds/rss/category/canada/', trust: NEWSPAPER },
  { id: 'global-canada', name: 'Global News',       regions: ['canada'], url: 'https://globalnews.ca/feed/', trust: BROADCASTER },

  // ---- United States ----
  { id: 'nyt-home',      name: 'The New York Times', regions: ['usa'], url: 'https://rss.nytimes.com/services/xml/rss/nyt/HomePage.xml', front: true, trust: NEWSPAPER },
  { id: 'wapo-national', name: 'The Washington Post', regions: ['usa'], url: 'https://feeds.washingtonpost.com/rss/national', trust: NEWSPAPER },
  { id: 'npr-news',      name: 'NPR',               regions: ['usa', 'world'], url: 'https://feeds.npr.org/1001/rss.xml', front: true, trust: PUBLIC_BROADCASTER },
  { id: 'pbs-headlines', name: 'PBS NewsHour',      regions: ['usa'], url: 'https://www.pbs.org/newshour/feeds/rss/headlines', trust: PUBLIC_BROADCASTER },
  { id: 'abc-us',        name: 'ABC News',          regions: ['usa'], url: 'https://abcnews.go.com/abcnews/topstories', trust: BROADCASTER },
  { id: 'cbs-latest',    name: 'CBS News',          regions: ['usa'], url: 'https://www.cbsnews.com/latest/rss/main', trust: BROADCASTER },

  // ---- United Kingdom ----
  { id: 'bbc-uk',        name: 'BBC News',          regions: ['uk', 'world'], url: 'https://feeds.bbci.co.uk/news/uk/rss.xml', trust: PUBLIC_BROADCASTER },
  { id: 'guardian-uk',   name: 'The Guardian',      regions: ['uk'], url: 'https://www.theguardian.com/uk/rss', trust: NEWSPAPER },
  { id: 'sky-news',      name: 'Sky News',          regions: ['uk'], url: 'https://feeds.skynews.com/feeds/rss/home.xml', trust: BROADCASTER },

  // ---- India ----
  { id: 'hindu-national', name: 'The Hindu',        regions: ['india'], url: 'https://www.thehindu.com/news/national/feeder/default.rss', front: true, trust: 'Long-established national newspaper with a formal readers\' editor and corrections page.' },
  { id: 'indian-express', name: 'The Indian Express', regions: ['india'], url: 'https://indianexpress.com/feed/', trust: NEWSPAPER },
  { id: 'ndtv-top',       name: 'NDTV',             regions: ['india'], url: 'https://feeds.feedburner.com/ndtvnews-top-stories', trust: BROADCASTER },
  { id: 'toi-top',        name: 'The Times of India', regions: ['india'], url: 'https://timesofindia.indiatimes.com/rssfeeds/-2128936835.cms', trust: NEWSPAPER },
  { id: 'hindustan-times', name: 'Hindustan Times',  regions: ['india'], url: 'https://www.hindustantimes.com/feeds/rss/india-news/rssfeed.xml', trust: NEWSPAPER },

  // ---- Australia ----
  { id: 'abc-australia', name: 'ABC News (Australia)', regions: ['australia'], url: 'https://www.abc.net.au/news/feed/51120/rss.xml', trust: PUBLIC_BROADCASTER },

  // ---- World ----
  { id: 'bbc-world',     name: 'BBC News',          regions: ['world'], url: 'https://feeds.bbci.co.uk/news/world/rss.xml', front: true, trust: PUBLIC_BROADCASTER },
  { id: 'cbc-world',     name: 'CBC News',          regions: ['world'], url: 'https://www.cbc.ca/webfeed/rss/rss-world', trust: PUBLIC_BROADCASTER },
  { id: 'aljazeera',     name: 'Al Jazeera',        regions: ['world'], url: 'https://www.aljazeera.com/xml/rss/all.xml', trust: BROADCASTER },
  { id: 'guardian-world', name: 'The Guardian',     regions: ['world'], url: 'https://www.theguardian.com/world/rss', trust: NEWSPAPER },
  { id: 'dw-world',      name: 'Deutsche Welle',    regions: ['world'], url: 'https://rss.dw.com/rdf/rss-en-all', trust: PUBLIC_BROADCASTER },

  // ---- Topic feeds (international) ----
  { id: 'bbc-business',  name: 'BBC News',          regions: ['world'], url: 'https://feeds.bbci.co.uk/news/business/rss.xml', trust: PUBLIC_BROADCASTER },
  { id: 'cnbc-top',      name: 'CNBC',              regions: ['world'], url: 'https://www.cnbc.com/id/100003114/device/rss/rss.html', trust: BROADCASTER },
  { id: 'bbc-tech',      name: 'BBC News',          regions: ['world'], url: 'https://feeds.bbci.co.uk/news/technology/rss.xml', trust: PUBLIC_BROADCASTER },
  { id: 'ars-technica',  name: 'Ars Technica',      regions: ['world'], url: 'https://feeds.arstechnica.com/arstechnica/index', trust: 'Long-running technology news site with an editorial corrections policy.' },
  { id: 'bbc-science',   name: 'BBC News',          regions: ['world'], url: 'https://feeds.bbci.co.uk/news/science_and_environment/rss.xml', trust: PUBLIC_BROADCASTER },
  { id: 'nasa-news',     name: 'NASA',              regions: ['world'], url: 'https://www.nasa.gov/news-release/feed/', trust: 'Official US space agency.' },
  { id: 'bbc-health',    name: 'BBC News',          regions: ['world'], url: 'https://feeds.bbci.co.uk/news/health/rss.xml', trust: PUBLIC_BROADCASTER },
  { id: 'who-news',      name: 'World Health Organization', regions: ['world'], url: 'https://www.who.int/rss-feeds/news-english.xml', trust: 'Official United Nations health agency.' },
  { id: 'guardian-environment', name: 'The Guardian', regions: ['world'], url: 'https://www.theguardian.com/environment/rss', trust: NEWSPAPER },
  { id: 'bbc-sport',     name: 'BBC Sport',         regions: ['world'], url: 'https://feeds.bbci.co.uk/sport/rss.xml', trust: PUBLIC_BROADCASTER },
  { id: 'espn-top',      name: 'ESPN',              regions: ['world'], url: 'https://www.espn.com/espn/rss/news', trust: BROADCASTER },
  { id: 'guardian-business', name: 'The Guardian',  regions: ['world'], url: 'https://www.theguardian.com/business/rss', trust: NEWSPAPER },
  // ---- Local news (cities and states) ----
  { id: 'cbc-toronto', name: 'CBC Toronto', regions: ['canada', 'ontario', 'toronto'], url: 'https://www.cbc.ca/webfeed/rss/rss-canada-toronto', trust: PUBLIC_BROADCASTER },
  { id: 'cbc-ottawa', name: 'CBC Ottawa', regions: ['canada', 'ontario', 'ottawa'], url: 'https://www.cbc.ca/webfeed/rss/rss-canada-ottawa', trust: PUBLIC_BROADCASTER },
  { id: 'cbc-montreal', name: 'CBC Montreal', regions: ['canada', 'quebec', 'montreal'], url: 'https://www.cbc.ca/webfeed/rss/rss-canada-montreal', trust: PUBLIC_BROADCASTER },
  { id: 'cbc-calgary', name: 'CBC Calgary', regions: ['canada', 'alberta', 'calgary'], url: 'https://www.cbc.ca/webfeed/rss/rss-canada-calgary', trust: PUBLIC_BROADCASTER },
  { id: 'cbc-edmonton', name: 'CBC Edmonton', regions: ['canada', 'alberta'], url: 'https://www.cbc.ca/webfeed/rss/rss-canada-edmonton', trust: PUBLIC_BROADCASTER },
  { id: 'cbc-vancouver', name: 'CBC British Columbia', regions: ['canada', 'british-columbia', 'vancouver'], url: 'https://www.cbc.ca/webfeed/rss/rss-canada-britishcolumbia', trust: PUBLIC_BROADCASTER },
  { id: 'nyt-newyork', name: 'The New York Times', regions: ['usa', 'new-york-state', 'new-york-city'], url: 'https://rss.nytimes.com/services/xml/rss/nyt/NYRegion.xml', trust: NEWSPAPER },
  { id: 'latimes-local', name: 'Los Angeles Times', regions: ['usa', 'california', 'los-angeles'], url: 'https://www.latimes.com/local/rss2.0.xml', trust: NEWSPAPER },
  { id: 'texas-tribune', name: 'The Texas Tribune', regions: ['usa', 'texas'], url: 'https://www.texastribune.org/feeds/main/', trust: 'Nonprofit newsroom with published editorial standards and a corrections policy.' },
  { id: 'toi-mumbai', name: 'The Times of India', regions: ['india', 'maharashtra', 'mumbai'], url: 'https://timesofindia.indiatimes.com/rssfeeds/-2128821991.cms', trust: NEWSPAPER },
  { id: 'toi-delhi', name: 'The Times of India', regions: ['india', 'delhi'], url: 'https://timesofindia.indiatimes.com/rssfeeds/-2128816011.cms', trust: NEWSPAPER },
  { id: 'hindu-bengaluru', name: 'The Hindu', regions: ['india', 'karnataka', 'bengaluru'], url: 'https://www.thehindu.com/news/cities/bangalore/feeder/default.rss', trust: HINDU },
  { id: 'hindu-kerala', name: 'The Hindu', regions: ['india', 'kerala'], url: 'https://www.thehindu.com/news/national/kerala/feeder/default.rss', trust: HINDU },
  { id: 'hindu-chennai', name: 'The Hindu', regions: ['india', 'tamil-nadu', 'chennai'], url: 'https://www.thehindu.com/news/cities/chennai/feeder/default.rss', trust: HINDU },
  { id: 'hindu-hyderabad', name: 'The Hindu', regions: ['india', 'telangana', 'hyderabad'], url: 'https://www.thehindu.com/news/cities/Hyderabad/feeder/default.rss', trust: HINDU },
  { id: 'guardian-london', name: 'The Guardian', regions: ['uk', 'london'], url: 'https://www.theguardian.com/uk/london/rss', trust: NEWSPAPER },
  { id: 'abc-sydney', name: 'ABC News (Australia)', regions: ['australia', 'sydney'], url: 'https://www.abc.net.au/news/feed/45910/rss.xml', trust: PUBLIC_BROADCASTER },
];

// Weight: front-page feeds count more when ranking. Feeds without "front" are niche sections.
export const SOURCES = RAW_SOURCES.map((s) => ({ ...s, weight: s.front ? 4 : 2 }));
