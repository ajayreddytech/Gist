// Older news for time frames longer than the daily feeds keep (more than POOL_HOURS).
// Gemini searches the web (Google Search grounding) for each place or category the reader picked,
// over the chosen time frame. Results are saved per day, so the same search is not paid for twice.
import { createHash } from 'node:crypto';
import { POOL_HOURS, todayKey } from './store.js';
import { getJson, setJson } from './firestore.js';
import { modelChain } from './summarize.js';
import { REGIONS } from './regions.js';
import { TOPICS } from './topics.js';

const TIMEOUT_MS = 40000;
const MAX_ITEMS = 15;        // articles asked for per place or category
const MAX_TARGETS = 12;      // places and categories searched in one request
const PARALLEL = 4;

// The archive is used only for time frames longer than the daily feeds keep.
export function usesArchive(hours) {
  return hours > POOL_HOURS;
}

function labelFor(kind, id) {
  if (kind === 'topic') return TOPICS.find((t) => t.id === id)?.label || id;
  return REGIONS.find((r) => r.id === id)?.label || id;
}

const day = (d) => d.toISOString().slice(0, 10);

function prompt(label, from, to) {
  return `Use Google Search. Find up to ${MAX_ITEMS} real news articles published from ${day(from)} to ${day(to)} (YYYY-MM-DD) about: ${label}.
Only include articles you actually found in the search results. Never invent a link.
Return ONLY a JSON array, no other text: [{"title": "...", "url": "https://...", "outlet": "...", "published": "YYYY-MM-DD", "headline": "...", "whatHappened": "..."}]
"headline": one plain phrase, max 9 words. "whatHappened": at most 2 short sentences, max 25 words, using only facts from the article, in plain words.`;
}

// Asks Gemini for one place or category. Tries the model chain in order; returns [] if none answers.
async function askGemini(label, from, to) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) return null;
  for (const model of modelChain()) {
    try {
      const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: 'POST',
        signal: AbortSignal.timeout(TIMEOUT_MS),
        headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: prompt(label, from, to) }] }],
          tools: [{ google_search: {} }],
          generationConfig: { temperature: 0.2 },
        }),
      });
      if (!res.ok) { console.error(`[gist] archive: ${model} answered ${res.status}`); continue; }
      const body = await res.json();
      const text = (body.candidates?.[0]?.content?.parts || []).map((p) => p.text || '').join('');
      const start = text.indexOf('['), end = text.lastIndexOf(']');
      if (start < 0 || end < start) continue;
      const items = JSON.parse(text.slice(start, end + 1));
      if (Array.isArray(items)) return items;
    } catch (err) {
      console.error(`[gist] archive: ${model} failed`, err.message);
    }
  }
  return null;
}

// Turns one search result into a story in the same shape the feeds use. Items without a real web link,
// or dated outside the time frame, are dropped.
function toStory(item, kind, id, from, to) {
  const url = String(item?.url || '').trim();
  if (!/^https?:\/\/[^\s]+$/i.test(url)) return null;
  const published = Date.parse(String(item.published || ''));
  if (!Number.isFinite(published) || published < from.getTime() || published > to.getTime() + 864e5) return null;
  const title = String(item.title || '').replace(/\s+/g, ' ').trim().slice(0, 200);
  if (!title) return null;
  const outlet = String(item.outlet || new URL(url).hostname.replace(/^www\./, '')).slice(0, 80);
  const span = Math.max(1, to.getTime() - from.getTime());
  return {
    id: createHash('sha1').update(url).digest('hex').slice(0, 12),
    title,
    description: String(item.whatHappened || '').slice(0, 600),
    link: url,
    published: new Date(published).toISOString(),
    outlets: [outlet],
    confirmedBy: 1,
    archive: true,                       // found by search, not confirmed by two outlets
    links: [{ outlet, url }],
    regions: kind === 'place' ? [id] : [],
    topics: kind === 'topic' ? [id] : [],
    score: Math.round((50 + ((published - from.getTime()) / span) * 50) * 10) / 10,
    summary: {
      headline: String(item.headline || title).slice(0, 120),
      whatHappened: String(item.whatHappened || '').slice(0, 300),
      whyItMatters: '',
    },
  };
}

// Stories for the chosen places and categories over the time frame. Each search is saved for the day.
export async function archiveStories({ hours, places = [], topics = [] }) {
  if (!process.env.GEMINI_API_KEY) return [];
  const to = new Date();
  const from = new Date(Date.now() - hours * 36e5);
  const targets = [
    ...places.map((id) => ({ kind: 'place', id })),
    ...topics.map((id) => ({ kind: 'topic', id })),
  ].slice(0, MAX_TARGETS);
  const stories = [];
  for (let i = 0; i < targets.length; i += PARALLEL) {
    const group = targets.slice(i, i + PARALLEL);
    const results = await Promise.all(group.map(async ({ kind, id }) => {
      const path = `archive/${kind}-${id}-${hours}-${todayKey()}`;
      let items = null;
      try {
        const saved = await getJson(path);
        if (saved && Array.isArray(saved.items)) items = saved.items;
      } catch { /* not saved yet */ }
      if (!items) {
        items = (await askGemini(labelFor(kind, id), from, to)) || [];
        try { await setJson(path, { items, at: Date.now() }); } catch (err) { console.error('[gist] archive not saved', err.message); }
      }
      return items.map((item) => toStory(item, kind, id, from, to)).filter(Boolean);
    }));
    for (const list of results) stories.push(...list);
  }
  // One copy of each link.
  const seen = new Set();
  return stories.filter((s) => (seen.has(s.link) ? false : seen.add(s.link)));
}
