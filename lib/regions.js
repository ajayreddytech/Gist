// Where a reader can get news from. A story belongs to a region when its headline or
// summary mentions the region (or when it comes from a feed tagged with that country).
// Add a region by giving it an id, a label, a group and a regex for the words that place a story in it.

export const REGION_GROUPS = ['World', 'Countries', 'Provinces & states', 'Cities'];

export const REGIONS = [
  { id: 'world', label: 'World', group: 'World', match: null },

  { id: 'canada', label: 'Canada', group: 'Countries', match: /\b(canad(a|ian|ians))\b/i },
  { id: 'usa', label: 'United States', group: 'Countries', match: /\b(u\.s\.|united states|american|americans|usa)\b/i },
  { id: 'uk', label: 'United Kingdom', group: 'Countries', match: /\b(britain|british|england|scotland|wales|uk)\b/i },
  { id: 'india', label: 'India', group: 'Countries', match: /\b(india|indian)\b/i },
  { id: 'australia', label: 'Australia', group: 'Countries', match: /\b(australia|australian)\b/i },

  { id: 'ontario', label: 'Ontario', group: 'Provinces & states', match: /\b(ontario|toronto|ottawa|gta)\b/i },
  { id: 'quebec', label: 'Quebec', group: 'Provinces & states', match: /\b(quebec|québec|montreal|montréal)\b/i },
  { id: 'british-columbia', label: 'British Columbia', group: 'Provinces & states', match: /\b(british columbia|b\.c\.|vancouver)\b/i },
  { id: 'alberta', label: 'Alberta', group: 'Provinces & states', match: /\b(alberta|calgary|edmonton)\b/i },
  { id: 'california', label: 'California', group: 'Provinces & states', match: /\b(california|los angeles|san francisco|san diego|sacramento)\b/i },
  { id: 'new-york-state', label: 'New York State', group: 'Provinces & states', match: /\b(new york state|albany|buffalo)\b/i },
  { id: 'texas', label: 'Texas', group: 'Provinces & states', match: /\b(texas|houston|dallas|austin, texas)\b/i },
  { id: 'florida', label: 'Florida', group: 'Provinces & states', match: /\bflorida\b/i },
  { id: 'maharashtra', label: 'Maharashtra', group: 'Provinces & states', match: /\b(maharashtra|mumbai|pune)\b/i },
  { id: 'karnataka', label: 'Karnataka', group: 'Provinces & states', match: /\b(karnataka|bengaluru|bangalore)\b/i },
  { id: 'tamil-nadu', label: 'Tamil Nadu', group: 'Provinces & states', match: /\b(tamil nadu|chennai)\b/i },
  { id: 'kerala', label: 'Kerala', group: 'Provinces & states', match: /\b(kerala|kochi|thiruvananthapuram)\b/i },
  { id: 'telangana', label: 'Telangana', group: 'Provinces & states', match: /\b(telangana|hyderabad)\b/i },

  { id: 'toronto', label: 'Toronto', group: 'Cities', match: /\b(toronto|gta|greater toronto)\b/i },
  { id: 'ottawa', label: 'Ottawa', group: 'Cities', match: /\bottawa\b/i },
  { id: 'montreal', label: 'Montreal', group: 'Cities', match: /\b(montreal|montréal)\b/i },
  { id: 'vancouver', label: 'Vancouver', group: 'Cities', match: /\bvancouver\b/i },
  { id: 'calgary', label: 'Calgary', group: 'Cities', match: /\bcalgary\b/i },
  { id: 'new-york-city', label: 'New York City', group: 'Cities', match: /\b(new york city|nyc|manhattan|brooklyn)\b/i },
  { id: 'los-angeles', label: 'Los Angeles', group: 'Cities', match: /\blos angeles\b/i },
  { id: 'chicago', label: 'Chicago', group: 'Cities', match: /\bchicago\b/i },
  { id: 'london', label: 'London', group: 'Cities', match: /\blondon\b/i },
  { id: 'sydney', label: 'Sydney', group: 'Cities', match: /\bsydney\b/i },
  { id: 'mumbai', label: 'Mumbai', group: 'Cities', match: /\b(mumbai|bombay)\b/i },
  { id: 'delhi', label: 'Delhi', group: 'Cities', match: /\b(delhi|new delhi)\b/i },
  { id: 'bengaluru', label: 'Bengaluru', group: 'Cities', match: /\b(bengaluru|bangalore)\b/i },
  { id: 'chennai', label: 'Chennai', group: 'Cities', match: /\bchennai\b/i },
  { id: 'hyderabad', label: 'Hyderabad', group: 'Cities', match: /\bhyderabad\b/i },
];

// Regions a story belongs to, from its text and from the feed's own country tag.
// Every story also belongs to "world" (the global view).
export function regionsFor(text, sourceRegions = []) {
  const ids = new Set(['world', ...sourceRegions]);
  for (const r of REGIONS) {
    if (r.match && r.match.test(text)) ids.add(r.id);
  }
  return [...ids];
}
