// Pure selection logic: which cards a reader sees. Used by the browser and by the tests.
// Rules:
//   - a story is shown for a region only if it belongs to that region
//   - if any categories or keywords are chosen, ONLY matching stories are shown
//   - "Must-know headlines" means the story was confirmed by 2+ trusted outlets
//   - stories are shown most important first, up to the chosen count

export const MUST_KNOW_ID = 'top';
export const COUNT_CHOICES = [5, 10, 15, 20];
export const MAX_COUNT = 50;

export const DEFAULT_PREFS = {
  regions: ['canada', 'toronto', 'india', 'world'],
  topics: [],     // empty = every category
  keywords: [],   // words the reader follows, e.g. "Raptors", "electric cars"
  count: 5,       // cards per region
};

export function sanitizePrefs(input, { regionIds = [], topicIds = [] } = {}) {
  const regions = Array.isArray(input?.regions)
    ? [...new Set(input.regions.filter((r) => regionIds.includes(r)))]
    : DEFAULT_PREFS.regions.slice();
  const topics = Array.isArray(input?.topics)
    ? [...new Set(input.topics.filter((t) => topicIds.includes(t)))]
    : [];
  const keywords = Array.isArray(input?.keywords)
    ? [...new Set(input.keywords.map((k) => String(k).trim().slice(0, 40)).filter(Boolean))].slice(0, 30)
    : [];
  let count = Math.round(Number(input?.count));
  if (!Number.isFinite(count)) count = DEFAULT_PREFS.count;
  count = Math.min(MAX_COUNT, Math.max(1, count));
  return { regions, topics, keywords, count };
}

export function matchesPrefs(story, prefs) {
  const hasTopics = prefs.topics.length > 0;
  const hasKeywords = prefs.keywords.length > 0;
  if (!hasTopics && !hasKeywords) return true;

  if (hasTopics) {
    if (prefs.topics.includes(MUST_KNOW_ID) && story.confirmedBy >= 2) return true;
    if (story.topics.some((t) => prefs.topics.includes(t))) return true;
  }
  if (hasKeywords) {
    const text = `${story.title} ${story.description}`.toLowerCase();
    if (prefs.keywords.some((k) => text.includes(k.toLowerCase()))) return true;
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
