// People the reader follows: news about a named person, found with a Google News search for their name.
// Each person gets their own tab. A person's results are reused for 10 minutes, like the reader's websites.
import { createHash } from 'node:crypto';
import { parseFeed } from './rss.js';
import { topicsFor } from './topics.js';
import { simplifyStory } from './simplify.js';
import { PERSON_PREFIX, MAX_PEOPLE, MAX_NAME } from '../public/select.js';

const FETCH_TIMEOUT_MS = 8000;
const RECENT_HOURS = 36;
const CACHE_MS = 10 * 60 * 1000;
const MAX_ITEMS = 40;               // news items kept per person
const cache = new Map();            // name -> { at, items, error }

// Clean list of names: trimmed, no duplicates (any capitals), at most MAX_PEOPLE.
export function cleanNames(names) {
  const seen = new Set();
  const out = [];
  for (const raw of names || []) {
    const name = String(raw || '').replace(/\s+/g, ' ').trim().slice(0, MAX_NAME);
    const key = name.toLowerCase();
    if (name.length < 2 || seen.has(key)) continue;
    seen.add(key);
    out.push(name);
    if (out.length >= MAX_PEOPLE) break;
  }
  return out;
}

function searchUrl(name) {
  return `https://news.google.com/rss/search?q=${encodeURIComponent(`"${name}"`)}&hl=en-CA&gl=CA&ceid=CA:en`;
}

// Google News titles end with " - Outlet name". Split the outlet off the headline.
function splitOutlet(title) {
  const m = title.match(/^(.*\S)\s+-\s+([^-]+)$/);
  return m ? { title: m[1], outlet: m[2].trim() } : { title, outlet: 'Google News' };
}

async function latestFor(name) {
  const hit = cache.get(name);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit;
  let entry;
  try {
    const res = await fetch(searchUrl(name), {
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; Gist/1.0; news reader)', Accept: 'application/rss+xml, application/xml;q=0.9, */*;q=0.5' },
      redirect: 'follow',
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    entry = { at: Date.now(), items: parseFeed(await res.text()).slice(0, MAX_ITEMS), error: null };
  } catch (err) {
    entry = { at: Date.now(), items: [], error: err.message };
  }
  cache.set(name, entry);
  return entry;
}

function storyFrom(item, name) {
  const { title, outlet } = splitOutlet(item.title);
  const text = `${title} ${item.description || ''}`;
  const ageH = item.published ? (Date.now() - Date.parse(item.published)) / 36e5 : Infinity;
  const story = {
    id: 'person-' + createHash('sha1').update(`${name.toLowerCase()}|${item.link}`).digest('hex').slice(0, 12),
    title,
    description: (item.description || '').slice(0, 600),
    link: item.link,
    published: item.published || null,
    outlets: [outlet],
    confirmedBy: 1,
    links: [{ outlet, url: item.link }],
    regions: [PERSON_PREFIX + name],
    topics: topicsFor(text),
    score: Math.round((1 + Math.max(0, RECENT_HOURS - ageH) / 2) * 10) / 10,
  };
  story.summary = simplifyStory(story);
  return story;
}

// Stories about each person within the time frame, newest first.
export async function personStories(names, hours) {
  const errors = [];
  const cutoff = Date.now() - hours * 36e5;
  const lists = await Promise.all(cleanNames(names).map(async (name) => {
    const entry = await latestFor(name);
    if (entry.error) errors.push(`${name}: ${entry.error}`);
    else if (!entry.items.length) errors.push(`${name}: no news found for this name yet.`);
    return entry.items
      .filter((i) => i.title && i.link && (!i.published || Date.parse(i.published) >= cutoff))
      .map((item) => storyFrom(item, name));
  }));
  const seen = new Set();
  const stories = lists.flat()
    .filter((s) => (seen.has(s.id) ? false : seen.add(s.id)))
    .sort((a, b) => b.score - a.score);
  return { stories, errors };
}
