// Pure selection logic: which cards a reader sees. Used by the browser and by the tests.
// Rules:
//   - a story is shown for a region only if it belongs to that region
//   - if any categories are chosen, ONLY matching stories are shown
//   - "Must-know headlines" means the story was confirmed by 2+ trusted outlets
//   - stories are shown most important first, up to the chosen count

export const MUST_KNOW_ID = 'top';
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

// Any whole number of hours from 1 to one year is allowed (the wheels build it from days, weeks, months, years).
export function normalizeHours(value) {
  const h = Number(value);
  return Number.isInteger(h) && h >= 1 && h <= 8760 ? h : 48;
}

export const DEFAULT_PREFS = {
  regions: ['canada', 'toronto', 'india', 'world'],
  topics: [],     // empty = every category
  count: 5,       // cards per region
  hours: 48,      // time frame: how far back stories may be
};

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
  return { regions, topics, count, hours: normalizeHours(input?.hours) };
}

export function matchesPrefs(story, prefs) {
  const hasTopics = prefs.topics.length > 0;
  if (!hasTopics) return true;

  if (hasTopics) {
    if (prefs.topics.includes(MUST_KNOW_ID) && story.confirmedBy >= 2) return true;
    if (story.topics.some((t) => prefs.topics.includes(t))) return true;
  }
  return false;
}

// Returns the cards for one region, most important first.
// "available" is how many stories matched in total, so the UI can explain a short list.
export function selectCards(stories, prefs, regionId) {
  const inRegion = stories
    .filter((s) => s.regions.includes(regionId))
    .sort((a, b) => b.score - a.score);
  const matched = inRegion.filter((s) => matchesPrefs(s, prefs));
  return {
    items: matched.slice(0, prefs.count),
    available: matched.length,
  };
}
