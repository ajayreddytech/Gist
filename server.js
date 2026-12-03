// Gist: the real news, in swipes.
// Run with:  node server.js   then open  http://localhost:3000
import http from 'node:http';
import { readFile, writeFile, readdir, unlink, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { extname, join, normalize, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildPool } from './lib/pipeline.js';
import { TOPICS } from './lib/topics.js';
import { REGIONS, SOURCES } from './lib/sources.js';

const ROOT = dirname(fileURLToPath(import.meta.url));
const PUBLIC = join(ROOT, 'public');
const DATA = join(ROOT, 'data');
const PORT = Number(process.env.PORT) || 3000;
const TZ = process.env.GIST_TZ || 'America/Toronto';
const KEEP_DAYS = 7;

const DEFAULT_PREFS = {
  regions: { canada: true, toronto: true, india: true, global: true },
  topics: [],          // empty = all topics
  keywords: [],        // extra words the reader cares about, e.g. "Raptors", "electric cars"
  strict: false,       // true = only show stories that match topics/keywords
  count: 5,            // 5, 10, 15 or 20 cards per region
};
const COUNTS = [5, 10, 15, 20];

await mkdir(DATA, { recursive: true });
const PREFS_FILE = join(DATA, 'prefs.json');

// ---------- daily pool ----------
const pools = new Map();     // dateKey -> pool
const building = new Map();  // dateKey -> Promise

function todayKey() {
  // en-CA formats as YYYY-MM-DD
  return new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
}

async function poolFile(key) { return join(DATA, `pool-${key}.json`); }

async function getPool(key, { force = false } = {}) {
  if (!force && pools.has(key)) return pools.get(key);
  if (building.has(key)) return building.get(key);

  const job = (async () => {
    const file = await poolFile(key);
    if (!force && existsSync(file)) {
      const pool = JSON.parse(await readFile(file, 'utf8'));
      pools.set(key, pool);
      return pool;
    }
    console.log(`[gist] Building news pool for ${key} ...`);
    const pool = await buildPool(key);
    await writeFile(file, JSON.stringify(pool, null, 2));
    pools.set(key, pool);
    console.log(`[gist] Pool ready: ${Object.values(pool.regions).flat().length} card candidates, summaries: ${pool.summaryMode}`);
    await pruneOld();
    return pool;
  })().finally(() => building.delete(key));

  building.set(key, job);
  return job;
}

async function pruneOld() {
  const files = (await readdir(DATA)).filter((f) => f.startsWith('pool-')).sort();
  for (const f of files.slice(0, -KEEP_DAYS)) {
    await unlink(join(DATA, f)).catch(() => {});
  }
}

// Check every 30 minutes so a new day's news appears automatically.
async function dailyTick() {
  try { await getPool(todayKey()); } catch (err) { console.error('[gist] daily build failed:', err); }
}
setInterval(dailyTick, 30 * 60 * 1000).unref();

// ---------- preferences ----------
async function loadPrefs() {
  if (!existsSync(PREFS_FILE)) return structuredClone(DEFAULT_PREFS);
  try {
    return sanitizePrefs(JSON.parse(await readFile(PREFS_FILE, 'utf8')));
  } catch {
    return structuredClone(DEFAULT_PREFS);
  }
}

function sanitizePrefs(input) {
  const p = structuredClone(DEFAULT_PREFS);
  const validRegions = REGIONS.map((r) => r.id);
  const validTopics = new Set(TOPICS.map((t) => t.id));
  if (input?.regions) for (const r of validRegions) p.regions[r] = Boolean(input.regions[r]);
  if (Array.isArray(input?.topics)) p.topics = input.topics.filter((t) => validTopics.has(t));
  if (Array.isArray(input?.keywords)) {
    p.keywords = [...new Set(input.keywords.map((k) => String(k).trim().slice(0, 40)).filter(Boolean))].slice(0, 30);
  }
  p.strict = Boolean(input?.strict);
  if (COUNTS.includes(Number(input?.count))) p.count = Number(input.count);
  return p;
}

// ---------- selection: which cards a reader sees ----------
function matchesInterest(story, prefs) {
  if (prefs.topics.length && story.topics.some((t) => prefs.topics.includes(t))) return true;
  if (prefs.keywords.length) {
    const text = `${story.title} ${story.description}`.toLowerCase();
    if (prefs.keywords.some((k) => text.includes(k.toLowerCase()))) return true;
  }
  return false;
}

function selectFor(pool, region, prefs) {
  const stories = pool.regions[region].map((id) => pool.stories[id]).filter(Boolean);
  const hasInterests = prefs.topics.length > 0 || prefs.keywords.length > 0;
  let chosen;
  let note = '';
  if (hasInterests) {
    const matched = stories.filter((s) => matchesInterest(s, prefs));
    if (prefs.strict) {
      chosen = matched;
      if (matched.length < prefs.count) {
        note = `Only ${matched.length} trusted stories matched your interests today.`;
      }
    } else {
      const rest = stories.filter((s) => !matched.includes(s));
      chosen = [...matched, ...rest];
    }
  } else {
    chosen = stories;
  }
  return { items: chosen.slice(0, prefs.count).map((s) => ({ ...s, matchesInterest: hasInterests && matchesInterest(s, prefs) })), note };
}

// ---------- HTTP ----------
const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json' };

function send(res, status, body, type = 'application/json; charset=utf-8') {
  res.writeHead(status, { 'content-type': type, 'cache-control': 'no-store' });
  res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
}

async function readBody(req) {
  let raw = '';
  for await (const chunk of req) {
    raw += chunk;
    if (raw.length > 100_000) throw new Error('Body too large');
  }
  return raw ? JSON.parse(raw) : {};
}

async function handleApi(req, res, url) {
  if (req.method === 'GET' && url.pathname === '/api/meta') {
    return send(res, 200, { regions: REGIONS, topics: TOPICS.map(({ id, label }) => ({ id, label })), counts: COUNTS, timezone: TZ, sources: SOURCES.map(({ id, name, region, trust }) => ({ id, name, region, trust })) });
  }

  if (req.method === 'GET' && url.pathname === '/api/prefs') {
    return send(res, 200, await loadPrefs());
  }

  if (req.method === 'PUT' && url.pathname === '/api/prefs') {
    const prefs = sanitizePrefs(await readBody(req));
    await writeFile(PREFS_FILE, JSON.stringify(prefs, null, 2));
    return send(res, 200, prefs);
  }

  if (req.method === 'GET' && url.pathname === '/api/feed') {
    const key = todayKey();
    const pool = await getPool(key);
    const region = url.searchParams.get('region');
    if (!pool.regions[region]) return send(res, 400, { error: 'Unknown region' });
    const prefs = await loadPrefs();
    const { items, note } = selectFor(pool, region, prefs);
    return send(res, 200, { date: key, region, generatedAt: pool.generatedAt, summaryMode: pool.summaryMode, errors: pool.errors, note, items });
  }

  if (req.method === 'POST' && url.pathname === '/api/refresh') {
    const pool = await getPool(todayKey(), { force: true });
    return send(res, 200, { ok: true, generatedAt: pool.generatedAt, summaryMode: pool.summaryMode, errors: pool.errors });
  }

  return send(res, 404, { error: 'Not found' });
}

async function handleStatic(res, pathname) {
  const rel = pathname === '/' ? 'index.html' : pathname.slice(1);
  const file = normalize(join(PUBLIC, rel));
  if (!file.startsWith(PUBLIC)) return send(res, 403, 'Forbidden', 'text/plain');
  try {
    const body = await readFile(file);
    return send(res, 200, body, MIME[extname(file)] || 'application/octet-stream');
  } catch {
    return send(res, 404, 'Not found', 'text/plain');
  }
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  try {
    if (url.pathname.startsWith('/api/')) return await handleApi(req, res, url);
    return await handleStatic(res, url.pathname);
  } catch (err) {
    console.error('[gist] request error:', err);
    return send(res, 500, { error: err.message || 'Server error' });
  }
});

server.listen(PORT, () => {
  console.log(`Gist is running at http://localhost:${PORT}`);
  console.log(process.env.GEMINI_API_KEY ? 'AI summaries: ON (Gemini)' : 'AI summaries: OFF (set GEMINI_API_KEY for kid-friendly rewrites)');
  dailyTick();
});
