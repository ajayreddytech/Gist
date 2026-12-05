// The reader's own websites. Each entry can be an RSS/Atom feed link or a plain website link.
// For a website link, Gist looks for the site's feed; if there is none, it reads the front page
// and the article pages it links to, to find their headlines and dates.
// Only the sites the reader has switched on are read. Their stories show under the "My sites" place.
import { createHash } from 'node:crypto';
import { parseFeed } from './rss.js';
import { topicsFor } from './topics.js';
import { simplifyStory } from './simplify.js';
import { SITES_ID, MAX_SITES } from '../public/select.js';

const FETCH_TIMEOUT_MS = 8000;
const RECENT_HOURS = 36;
const CACHE_MS = 10 * 60 * 1000;    // a site's latest items are reused for 10 minutes
const MAX_ARTICLES = 20;            // article pages checked per website
const cache = new Map();            // url -> { at, items, error }

// Only public web addresses. Local and private network addresses are refused.
export function cleanSiteUrl(raw) {
  let u;
  try {
    u = new URL(String(raw || '').trim());
  } catch {
    return null;
  }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
  const h = u.hostname.toLowerCase();
  const isPrivate = h === 'localhost' || h.endsWith('.local') || h.startsWith('[')
    || /^(127|10|0)\./.test(h) || /^192\.168\./.test(h) || /^169\.254\./.test(h)
    || /^172\.(1[6-9]|2\d|3[01])\./.test(h);
  return isPrivate ? null : u.href;
}

function siteName(url) {
  return new URL(url).hostname.replace(/^www\./, '');
}

async function getText(url) {
  const res = await fetch(url, {
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    headers: { 'User-Agent': 'Mozilla/5.0 (compatible; Gist/1.0; news reader)', Accept: 'text/html, application/rss+xml, application/atom+xml, application/xml;q=0.9, */*;q=0.5' },
    redirect: 'follow',
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.text();
}

const isFeed = (text) => /<(rss|feed)[\s>]|<rdf:RDF/i.test(text.slice(0, 3000));

function decodeText(s) {
  return s
    .replace(/<[^>]+>/g, ' ')
    .replace(/&#(\d+);/g, (m, n) => String.fromCodePoint(Number(n)))
    .replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

// The content of a <meta> tag, by its property or name.
function meta(html, key) {
  const k = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re1 = new RegExp(`<meta[^>]+(?:property|name)=["']${k}["'][^>]*content=["']([^"']*)["']`, 'i');
  const re2 = new RegExp(`<meta[^>]+content=["']([^"']*)["'][^>]*(?:property|name)=["']${k}["']`, 'i');
  const m = html.match(re1) || html.match(re2);
  return m ? decodeText(m[1]) : '';
}

// Feed links a page declares for itself (<link rel="alternate" type="application/rss+xml">).
function declaredFeeds(html, base) {
  const out = [];
  for (const m of html.matchAll(/<link\b[^>]*>/gi)) {
    const tag = m[0];
    if (!/type=["']application\/(rss|atom)\+xml["']/i.test(tag)) continue;
    const href = tag.match(/href=["']([^"']+)["']/i);
    if (href) out.push(new URL(decodeText(href[1]), base).href);
  }
  return out;
}

// The date an article page gives for itself, if any.
function publishedIn(html) {
  const candidates = [
    meta(html, 'article:published_time'), meta(html, 'og:published_time'), meta(html, 'article:modified_time'),
    meta(html, 'pubdate'), meta(html, 'publishdate'), meta(html, 'date'), meta(html, 'DC.date.issued'),
  ];
  const ld = html.match(/"datePublished"\s*:\s*"([^"]+)"/i);
  if (ld) candidates.push(ld[1]);
  const time = html.match(/<time[^>]+datetime=["']([^"']+)["']/i);
  if (time) candidates.push(time[1]);
  for (const c of candidates) {
    const d = Date.parse(c);
    if (!Number.isNaN(d)) return new Date(d).toISOString();
  }
  return null;
}

// Links on a front page that look like articles: same website, a real sentence as the link text.
function articleLinks(html, base) {
  const host = new URL(base).hostname.replace(/^www\./, '');
  const seen = new Set();
  const out = [];
  for (const m of html.matchAll(/<a\s[^>]*href=["']([^"'#]+)["'][^>]*>([\s\S]*?)<\/a>/gi)) {
    let link;
    try {
      link = new URL(decodeText(m[1]), base);
    } catch {
      continue;
    }
    const linkHost = link.hostname.replace(/^www\./, '');
    if (linkHost !== host && !linkHost.endsWith(`.${host}`)) continue;
    if (link.pathname.length < 6 || /\/(tag|tags|category|author|authors|video|videos|live|login|signin|subscribe|privacy|terms|about|contact)\b/i.test(link.pathname)) continue;
    const title = decodeText(m[2]);
    if (title.length < 25 || title.length > 220) continue;
    const href = link.href;
    if (seen.has(href)) continue;
    seen.add(href);
    out.push({ link: href, title });
  }
  return out;
}

async function articleItem(link, fallbackTitle) {
  try {
    const html = await getText(link);
    return {
      title: meta(html, 'og:title') || decodeText((html.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || '') || fallbackTitle,
      link,
      description: meta(html, 'og:description') || meta(html, 'description'),
      published: publishedIn(html),
    };
  } catch {
    return null;
  }
}

// Reads a website (feed or page) and returns its latest items: { title, link, description, published }.
async function itemsFor(url) {
  const text = await getText(url);
  if (isFeed(text)) return parseFeed(text);

  for (const feedUrl of declaredFeeds(text, url)) {
    try {
      const items = parseFeed(await getText(feedUrl));
      if (items.length) return items;
    } catch { /* try the next option */ }
  }

  const candidates = articleLinks(text, url).slice(0, MAX_ARTICLES);
  const items = (await Promise.all(candidates.map((c) => articleItem(c.link, c.title)))).filter(Boolean);
  return items.filter((i) => i.title && i.link);
}

async function latestFor(url) {
  const hit = cache.get(url);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit;
  let entry;
  try {
    entry = { at: Date.now(), items: await itemsFor(url), error: null };
  } catch (err) {
    entry = { at: Date.now(), items: [], error: err.message };
  }
  cache.set(url, entry);
  return entry;
}

function storyFrom(item, outlet) {
  const text = `${item.title} ${item.description || ''}`;
  const ageH = item.published ? (Date.now() - Date.parse(item.published)) / 36e5 : Infinity;
  const story = {
    id: 'site-' + createHash('sha1').update(item.link).digest('hex').slice(0, 12),
    title: item.title,
    description: (item.description || '').slice(0, 600),
    link: item.link,
    published: item.published || null,
    outlets: [outlet],
    confirmedBy: 1,
    links: [{ outlet, url: item.link }],
    regions: [SITES_ID],
    topics: topicsFor(text),
    score: Math.round((1 + Math.max(0, RECENT_HOURS - ageH) / 2) * 10) / 10,
  };
  story.summary = simplifyStory(story);
  return story;
}

// Stories from the reader's websites within the time frame, newest first.
// Items with no date on the site are included as "latest" and listed after the dated ones.
export async function siteStories(urls, hours) {
  const sites = [...new Set(urls.map(cleanSiteUrl).filter(Boolean))].slice(0, MAX_SITES);
  const errors = [];
  const cutoff = Date.now() - hours * 36e5;
  const lists = await Promise.all(sites.map(async (url) => {
    const outlet = siteName(url);
    const entry = await latestFor(url);
    if (entry.error) errors.push(`${outlet}: ${entry.error}`);
    else if (!entry.items.length) errors.push(`${outlet}: no stories found on this link. Try the site's RSS feed link.`);
    return entry.items.map((item) => ({ item, outlet }));
  }));
  const seen = new Set();
  const stories = lists.flat()
    .filter(({ item }) => !item.published || Date.parse(item.published) >= cutoff)
    .map(({ item, outlet }) => storyFrom(item, outlet))
    .filter((s) => (seen.has(s.id) ? false : seen.add(s.id)))
    .sort((a, b) => b.score - a.score);
  return { stories, errors };
}
