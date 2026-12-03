// Trusted news sources. Gist only ever reads from this list.
// Edit freely: add a feed by giving it an RSS/Atom URL and a region.
// Regions: "canada" | "toronto" | "india" | "global"
// (Toronto stories are also pulled from any Canada feed that mentions Toronto/GTA/Ontario.)
//
// "trust" is a short plain-English reason for listing the outlet. No list can
// guarantee every story is true, so Gist also cross-checks: a story reported by
// several independent trusted outlets gets a "Confirmed by N sources" badge.

const RAW_SOURCES = [
  // ---- Canada ----
  { id: 'cbc-top',      name: 'CBC News',      region: 'canada',  url: 'https://www.cbc.ca/webfeed/rss/rss-topstories',
    trust: 'Canada\'s public broadcaster with a published journalism standards and corrections policy.' },
  { id: 'cbc-canada',   name: 'CBC News',      region: 'canada',  url: 'https://www.cbc.ca/webfeed/rss/rss-canada',
    trust: 'Canada\'s public broadcaster with a published journalism standards and corrections policy.' },
  { id: 'cbc-business', name: 'CBC News',      region: 'canada',  url: 'https://www.cbc.ca/webfeed/rss/rss-business',
    trust: 'Canada\'s public broadcaster with a published journalism standards and corrections policy.' },

  // ---- Toronto ----
  { id: 'cbc-toronto',  name: 'CBC Toronto',   region: 'toronto', url: 'https://www.cbc.ca/webfeed/rss/rss-canada-toronto',
    trust: 'Local newsroom of Canada\'s public broadcaster.' },

  // ---- India ----
  { id: 'hindu-national', name: 'The Hindu',   region: 'india',   url: 'https://www.thehindu.com/news/national/feeder/default.rss',
    trust: 'Long-established national newspaper with a formal readers\' editor and corrections page.' },
  { id: 'bbc-india',      name: 'BBC News',    region: 'india',   url: 'https://feeds.bbci.co.uk/news/world/asia/india/rss.xml',
    trust: 'Public-service broadcaster with published editorial guidelines.' },

  // ---- Global ----
  { id: 'bbc-world',    name: 'BBC News',      region: 'global',  url: 'https://feeds.bbci.co.uk/news/world/rss.xml',
    trust: 'Public-service broadcaster with published editorial guidelines.' },
  { id: 'bbc-business', name: 'BBC News',      region: 'global',  url: 'https://feeds.bbci.co.uk/news/business/rss.xml',
    trust: 'Public-service broadcaster with published editorial guidelines.' },
  { id: 'bbc-tech',     name: 'BBC News',      region: 'global',  url: 'https://feeds.bbci.co.uk/news/technology/rss.xml',
    trust: 'Public-service broadcaster with published editorial guidelines.' },
  { id: 'bbc-science',  name: 'BBC News',      region: 'global',  url: 'https://feeds.bbci.co.uk/news/science_and_environment/rss.xml',
    trust: 'Public-service broadcaster with published editorial guidelines.' },
  { id: 'bbc-health',   name: 'BBC News',      region: 'global',  url: 'https://feeds.bbci.co.uk/news/health/rss.xml',
    trust: 'Public-service broadcaster with published editorial guidelines.' },
  { id: 'bbc-sport',    name: 'BBC News',      region: 'global',  url: 'https://feeds.bbci.co.uk/sport/rss.xml',
    trust: 'Public-service broadcaster with published editorial guidelines.' },
  { id: 'bbc-canada',   name: 'BBC News',      region: 'canada',  url: 'https://feeds.bbci.co.uk/news/world/us_and_canada/rss.xml',
    only: /\b(canad\w*|toronto|ottawa|ontario)\b/i, // this feed is mostly US news; keep only Canada stories
    trust: 'Public-service broadcaster with published editorial guidelines.' },
  { id: 'npr-news',     name: 'NPR',           region: 'global',  url: 'https://feeds.npr.org/1001/rss.xml',
    trust: 'US public radio with published ethics and corrections standards.' },
  { id: 'cbc-world',    name: 'CBC News',      region: 'global',  url: 'https://www.cbc.ca/webfeed/rss/rss-world',
    trust: 'Canada\'s public broadcaster with a published journalism standards and corrections policy.' },
];

// Main front-page feeds rank above niche section feeds when stories are ordered.
const FRONT_PAGE = new Set(['cbc-top', 'cbc-canada', 'cbc-world', 'hindu-national', 'bbc-world', 'npr-news']);
export const SOURCES = RAW_SOURCES.map((s) => ({ ...s, weight: FRONT_PAGE.has(s.id) ? 4 : 2 }));

export const REGIONS = [
  { id: 'canada',  label: 'Canada' },
  { id: 'toronto', label: 'Toronto' },
  { id: 'india',   label: 'India' },
  { id: 'global',  label: 'Global' },
];
