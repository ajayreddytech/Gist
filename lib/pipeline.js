// Builds one day's pool of stories:
//   1. fetch every trusted feed
//   2. group the same story reported by different outlets (cross-checking)
//   3. tag each story with regions (by its words and its feed) and topics
//   4. rank by importance: how many outlets cover it, how recent it is, how central the feed is
//   5. write plain-language summaries
import { createHash } from 'node:crypto';
import { SOURCES } from './sources.js';
import { parseFeed } from './rss.js';
import { topicsFor, keywordSet, overlap } from './topics.js';
import { REGIONS, regionsFor } from './regions.js';
import { summarizeStories, SUMMARY_VERSION } from './summarize.js';
import { enrichWithArticles } from './article.js';
import { simplifyStory } from './simplify.js';

const FETCH_TIMEOUT_MS = 10000;
const RECENT_HOURS = 36;   // stories this fresh get the full recency boost in the ranking
const PER_REGION = 30;     // each region keeps its own top stories, so small regions are not crowded out
const FRESH_HOURS = 48;    // plus the newest stories of each region, so short time frames still have cards
const PER_REGION_FRESH = 15;
const AI_STORIES = Number(process.env.GIST_AI_STORIES) || 120; // top stories that get AI summaries

async function fetchText(url) {
  const res = await fetch(url, {
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    headers: { 'User-Agent': 'Gist/1.0 (news reader; RSS)', Accept: 'application/rss+xml, application/xml, text/xml' },
    redirect: 'follow',
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.text();
}

function hoursOld(iso) {
  return iso ? (Date.now() - Date.parse(iso)) / 36e5 : Infinity;
}

async function collectArticles(errors, maxAgeHours) {
  const results = await Promise.all(SOURCES.map(async (src) => {
    try {
      const items = parseFeed(await fetchText(src.url));
      return items.slice(0, 100).map((it) => ({ ...it, src }));
    } catch (err) {
      errors.push(`${src.name}: ${err.message}`);
      return [];
    }
  }));
  return results.flat().filter((a) => hoursOld(a.published) <= maxAgeHours);
}

// Group articles that describe the same event. Returns clusters with the articles reporting it.
function clusterArticles(articles) {
  const clusters = [];
  for (const a of articles) {
    const words = keywordSet(a.title);
    const home = clusters.find((c) => c.words.size >= 3 && words.size >= 3 && overlap(c.words, words) >= 0.6);
    if (home) {
      home.articles.push(a);
      for (const w of words) home.words.add(w);
    } else {
      clusters.push({ words: new Set(words), articles: [a] });
    }
  }
  return clusters;
}

function storyFrom(cluster) {
  const articles = cluster.articles.slice().sort((a, b) => b.src.weight - a.src.weight || hoursOld(b.published) - hoursOld(a.published));
  const rep = articles[0];
  const outlets = [...new Set(articles.map((a) => a.src.name))];
  const text = articles.map((a) => `${a.title} ${a.description}`).join(' ');
  const sourceRegions = articles.flatMap((a) => a.src.regions);
  const newest = articles.reduce((m, a) => (a.published && (!m || a.published > m) ? a.published : m), null);
  const ageH = hoursOld(newest);
  const weight = Math.max(...articles.map((a) => a.src.weight));
  const score = Math.min(outlets.length, 5) * 10 + Math.max(0, RECENT_HOURS - ageH) / 2 + weight;

  return {
    id: createHash('sha1').update(rep.link).digest('hex').slice(0, 12),
    title: rep.title,
    description: rep.description.slice(0, 600),
    link: rep.link,
    published: newest,
    outlets,
    confirmedBy: outlets.length,
    links: articles.map((a) => ({ outlet: a.src.name, url: a.link })),
    regions: regionsFor(text, sourceRegions),
    topics: topicsFor(text),
    score: Math.round(score * 10) / 10,
  };
}

export async function buildPool(dateKey, hours = 168, previous = null) {
  const errors = [];
  const articles = await collectArticles(errors, hours);
  const ranked = clusterArticles(articles)
    .map(storyFrom)
    .sort((a, b) => b.score - a.score);
  const keep = new Set();
  for (const region of REGIONS) {
    const inRegion = ranked.filter((x) => x.regions.includes(region.id));
    for (const s of inRegion.slice(0, PER_REGION)) keep.add(s.id);
    for (const s of inRegion.filter((x) => hoursOld(x.published) <= FRESH_HOURS).slice(0, PER_REGION_FRESH)) keep.add(s.id);
  }
  const stories = ranked.filter((s) => keep.has(s.id));

  // A refresh keeps the summaries already written today; only stories not seen before are read and summarised.
  const known = new Map((previous?.stories || []).filter((s) => s.summary?.v === SUMMARY_VERSION).map((s) => [s.id, s.summary]));
  const fresh = stories.slice(0, AI_STORIES).filter((s) => !known.has(s.id));
  // A refresh has a shorter time budget (the website stops a request after about a minute).
  // Stories not reached this time are written on the next refresh.
  const quick = Boolean(previous);
  await enrichWithArticles(fresh, { budgetMs: quick ? 5000 : 12000 }); // read the full articles so vague headlines get their names and places
  const { mode, summaries } = fresh.length
    ? await summarizeStories(fresh, { budgetMs: quick ? 18000 : undefined })
    : { mode: previous?.summaryMode || 'basic', summaries: new Map() };
  for (const s of stories) {
    s.summary = known.get(s.id) ?? summaries.get(s.id) ?? simplifyStory(s);
  }
  return {
    date: dateKey,
    hours,
    generatedAt: new Date().toISOString(),
    summaryMode: mode,
    errors,
    stories,
  };
}
