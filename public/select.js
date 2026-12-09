// Pure selection logic: which cards a reader sees. Used by the browser and by the tests.
// Rules:
//   - a story is shown for a region only if it belongs to that region
//   - if any categories are chosen, ONLY matching stories are shown
//   - "Must-know headlines" means the story was confirmed by 2+ trusted outlets
//   - stories already read (any day) are hidden
//   - stories are shown most important first, up to the chosen count

// Stories from the reader's own websites all belong to this place.
export const SITES_ID = 'my-sites';
export const MAX_SITES = 8;
// People the reader follows: each one has its own tab, named "person:<name>".
export const PERSON_PREFIX = 'person:';
export const MAX_PEOPLE = 8;
export const MAX_NAME = 60;
// The time frame can go back up to 100 years (any number of hours, days, weeks, months or years).
export const MAX_HOURS = 100 * 8760;
// How far back stories may be. "hours" is what the server uses.
export const TIMEFRAMES = [
  { hours: 24, label: 'Past 24 hours' },
  { hours: 48, label: 'Past 48 hours' },
  { hours: 72, label: 'Past 3 days' },
  { hours: 120, label: 'Past 5 days' },
  { hours: 168, label: 'Past 1 week' },
  { hours: 336, label: 'Past 2 weeks' },
  { hours: 504, label: 'Past 3 weeks' },
  { hours: 720, label: 'Past 1 month' },
  { hours: 8760, label: 'Past 1 year' },
];
export const COUNT_CHOICES = [5, 10, 15, 20];
export const MAX_COUNT = 50;

// Any whole number of hours from 1 up to MAX_HOURS is allowed (the settings build it from hours, days, weeks, months, years).
export function normalizeHours(value) {
  const h = Number(value);
  return Number.isInteger(h) && h >= 1 && h <= MAX_HOURS ? h : 48;
}

export const DEFAULT_PREFS = {
  regions: ['canada', 'toronto', 'india', 'world'],
  mustKnow: true, // places show Must-know headlines (confirmed by 2+ outlets) by default
  topics: [],     // categories the reader follows; each gets its own worldwide must-know tab
  count: 5,       // cards per region
  hours: 48,      // time frame: how far back stories may be
  sites: [],      // the reader's own feeds: { url, name, on } (on = shown in the news)
  people: [],     // people the reader follows: { name, on }
  order: [],      // the order of the tabs in the floating bar (tab ids), kept on the account
};

export function sanitizePeople(input) {
  if (!Array.isArray(input)) return [];
  const seen = new Set();
  const out = [];
  for (const p of input) {
    const name = String(p?.name || '').replace(/\s+/g, ' ').trim().slice(0, MAX_NAME);
    const key = name.toLowerCase();
    if (name.length < 2 || seen.has(key)) continue;
    seen.add(key);
    out.push({ name, on: p?.on !== false });
    if (out.length >= MAX_PEOPLE) break;
  }
  return out;
}

export function sanitizeOrder(input) {
  if (!Array.isArray(input)) return [];
  const seen = new Set();
  const out = [];
  for (const id of input) {
    const tab = String(id || '').slice(0, 120);
    if (!tab || seen.has(tab)) continue;
    seen.add(tab);
    out.push(tab);
    if (out.length >= 200) break;
  }
  return out;
}

export function sanitizeSites(input) {
  if (!Array.isArray(input)) return [];
  const seen = new Set();
  const out = [];
  for (const s of input) {
    const url = String(s?.url || '').trim();
    if (!/^https?:\/\/[^\s]+$/i.test(url) || seen.has(url)) continue;
    seen.add(url);
    out.push({ url, name: String(s?.name || '').trim().slice(0, 60), on: s?.on !== false });
    if (out.length >= MAX_SITES) break;
  }
  return out;
}

export function sanitizePrefs(input, { regionIds = [], topicIds = [] } = {}) {
  const regions = Array.isArray(input?.regions)
    ? [...new Set(input.regions.filter((r) => regionIds.includes(r)))]
    : DEFAULT_PREFS.regions.slice();
  const topics = Array.isArray(input?.topics)
    ? [...new Set(input.topics.filter((t) => topicIds.includes(t)))]
    : [];
  let count = Math.round(Number(input?.count));
  if (!Number.isFinite(count)) count = DEFAULT_PREFS.count;
  count = Math.min(MAX_COUNT, Math.max(1, count));
  return {
    regions, mustKnow: true, topics, count, hours: normalizeHours(input?.hours),
    sites: sanitizeSites(input?.sites), people: sanitizePeople(input?.people), order: sanitizeOrder(input?.order),
  };
}

// A place tab: its stories, most important first. With Must-know on, only stories confirmed by 2+ outlets.
// "available" is how many matched in total, so the UI can explain a short list.
export function selectCards(stories, prefs, regionId) {
  const inRegion = stories
    .filter((s) => s.regions.includes(regionId))
    .filter((s) => !prefs.mustKnow || regionId === SITES_ID || regionId.startsWith(PERSON_PREFIX) || s.confirmedBy >= 2)
    .sort((a, b) => b.score - a.score);
  return { items: inRegion.slice(0, prefs.count), available: inRegion.length };
}

// A category tab: must-know stories (confirmed by 2+ outlets) in that category, from anywhere.
export function selectTopic(stories, prefs, topicId) {
  const matched = stories
    .filter((s) => s.confirmedBy >= 2 && s.topics.includes(topicId))
    .sort((a, b) => b.score - a.score);
  return { items: matched.slice(0, prefs.count), available: matched.length };
}

// ---------- same-story matching (used for "already read") ----------
// Lowercase words that carry meaning, for matching the same story across outlets and days.
const STOP = new Set(('the and for with from that this have has had was were are will would into over after '
  + 'says said say new news more about what when where their they them its it\'s also could should while '
  + 'amid how why who out up down just than then been being here there these those such only other some').split(' '));

export function keywordSet(text) {
  return new Set(
    String(text || '').toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/)
      .filter((w) => w.length > 2 && !STOP.has(w)),
  );
}

export function overlap(a, b) {
  if (!a.size || !b.size) return 0;
  let common = 0;
  for (const w of a) if (b.has(w)) common++;
  return common / Math.min(a.size, b.size);
}

// Two headlines describe the same story when they share at least 3 meaningful words
// and most of the shorter headline's words.
function sameStory(a, b) {
  if (a.size < 3 || b.size < 3) return false;
  let common = 0;
  for (const w of a) if (b.has(w)) common++;
  return common >= 3 && common / Math.min(a.size, b.size) >= 0.6;
}

// Builds a test for "already read". entries: [{ id, title }] saved from earlier swipes.
// A story is read if its id is in the list, or its headline is the same story as a read one.
export function readFilter(entries = []) {
  const ids = new Set(entries.map((e) => e.id));
  const titles = entries.map((e) => keywordSet(e.title)).filter((s) => s.size >= 3);
  return (story) => {
    if (ids.has(story.id)) return true;
    if (!titles.length) return false;
    const words = keywordSet(story.title);
    return titles.some((t) => sameStory(t, words));
  };
}
