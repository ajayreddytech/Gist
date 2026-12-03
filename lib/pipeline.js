// Builds one day's "pool" of stories:
//   1. fetch every trusted feed
//   2. group the same story reported by different outlets (cross-checking)
//   3. score and rank per region
//   4. write kid-friendly summaries
import { createHash } from 'node:crypto';
import { SOURCES } from './sources.js';
import { parseFeed } from './rss.js';
import { topicsFor, keywordSet, overlap } from './topics.js';
import { summarizeStories } from './summarize.js';
import { simplifyStory } from './simplify.js';

const FETCH_TIMEOUT_MS = 15000;
const MAX_AGE_HOURS = 36;
const POOL_PER_REGION = 40;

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

async function collectArticles(errors) {
  const results = await Promise.all(SOURCES.map(async (src) => {
    try {
      const items = parseFeed(await fetchText(src.url));
      return items.slice(0, 30).map((it) => ({ ...it, src }));
    } catch (err) {
      errors.push(`${src.name} (${src.region}): ${err.message}`);
      return [];
    }
  }));
  return results.flat()
    .filter((a) => hoursOld(a.published) <= MAX_AGE_HOURS)
    .filter((a) => regionsFor(a).size > 0);
}

// Group articles that describe the same event. Returns clusters with the list of distinct outlets.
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

function regionsFor(article) {
  const text = `${article.title} ${article.description}`;
  if (article.src.only && !article.src.only.test(text)) return new Set();
  const regions = new Set([article.src.region]);
  if (article.src.region === 'canada' && /\b(toronto|gta|ontario|greater toronto)\b/i.test(text)) {
    regions.add('toronto');
  }
  return regions;
}

function storyFrom(cluster) {
  const articles = cluster.articles.slice().sort((a, b) => b.src.weight - a.src.weight || hoursOld(b.published) - hoursOld(a.published));
  const rep = articles[0];
  const outlets = [...new Set(articles.map((a) => a.src.name))];
  const regions = new Set();
  for (const a of articles) for (const r of regionsFor(a)) regions.add(r);
  const text = articles.map((a) => `${a.title} ${a.description}`).join(' ');
  const newest = articles.reduce((m, a) => (a.published && (!m || a.published > m) ? a.published : m), null);
  const ageH = hoursOld(newest);
  const score = Math.min(outlets.length, 5) * 10 + Math.max(0, MAX_AGE_HOURS - ageH) / 2 + rep.src.weight;

  return {
    id: createHash('sha1').update(rep.link).digest('hex').slice(0, 12),
    title: rep.title,
    description: rep.description.slice(0, 600),
    link: rep.link,
    published: newest,
    outlets,
    confirmedBy: outlets.length,
    links: articles.map((a) => ({ outlet: a.src.name, url: a.link })),
    regions: [...regions],
    topics: topicsFor(text),
    score: Math.round(score * 10) / 10,
  };
}

export async function buildPool(dateKey) {
  const errors = [];
  const articles = await collectArticles(errors);
  const stories = clusterArticles(articles).map(storyFrom).sort((a, b) => b.score - a.score);

  const regions = {};
  for (const region of ['canada', 'toronto', 'india', 'global']) {
    regions[region] = stories
      .filter((s) => s.regions.includes(region))
      .slice(0, POOL_PER_REGION)
      .map((s) => s.id);
  }

  const used = new Set(Object.values(regions).flat());
  const pool = stories.filter((s) => used.has(s.id));

  const { mode, summaries } = await summarizeStories(pool);
  for (const s of pool) {
    const sum = summaries.get(s.id);
    s.summary = sum ?? simplifyStory(s);
  }
  return {
    date: dateKey,
    generatedAt: new Date().toISOString(),
    summaryMode: mode,
    errors,
    regions,
    stories: Object.fromEntries(pool.map((s) => [s.id, s])),
  };
}
