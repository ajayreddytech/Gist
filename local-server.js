// Gist: the real news, in swipes. Local server.
// Run with:  node server.js   then open  http://localhost:3000
// On Vercel the same routes run as functions in api/ (see vercel.json); this file is only for your computer.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { getPool, todayKey } from './lib/store.js';
import { DEFAULT_PREFS } from './public/select.js';
import { metaPayload, newsPayload, refreshPayload } from './lib/api.js';
import { sendJson, readJson } from './lib/http.js';
import { askAboutStory } from './lib/ask.js';

const ROOT = dirname(fileURLToPath(import.meta.url));
const PUBLIC = join(ROOT, 'public');
const PORT = Number(process.env.PORT) || 3000;

const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json' };

async function handleApi(req, res, url) {
  try {
    if (req.method === 'GET' && url.pathname === '/api/meta') return sendJson(res, 200, metaPayload());
    if (req.method === 'GET' && url.pathname === '/api/news') return sendJson(res, 200, await newsPayload(Number(url.searchParams.get('hours')), url.searchParams.getAll('site'), url.searchParams.getAll('person'), url.searchParams.getAll('place'), url.searchParams.getAll('topic')));
    if (req.method === 'POST' && url.pathname === '/api/refresh') return sendJson(res, 200, await refreshPayload(Number(url.searchParams.get('hours'))));
    if (req.method === 'GET' && url.pathname === '/api/cron') { const p = await getPool(todayKey(), { force: true, hours: DEFAULT_PREFS.hours }); return sendJson(res, 200, { ok: true, stories: p.stories.length }); }
    if (req.method === 'POST' && url.pathname === '/api/ask') {
      const { story, question } = await readJson(req);
      const q = String(question || '').trim().slice(0, 400);
      if (!q) return sendJson(res, 400, { error: 'Type a question first.' });
      return sendJson(res, 200, await askAboutStory(story, q));
    }
    return sendJson(res, 404, { error: 'Not found' });
  } catch (err) {
    console.error('[gist] request error:', err);
    return sendJson(res, 500, { error: err.message || 'Server error' });
  }
}

async function handleStatic(res, pathname) {
  const rel = pathname === '/' ? 'index.html' : pathname.slice(1);
  const file = normalize(join(PUBLIC, rel));
  if (!file.startsWith(PUBLIC)) return sendJson(res, 403, { error: 'Forbidden' });
  try {
    const body = await readFile(file);
    res.writeHead(200, { 'content-type': MIME[extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' });
    return res.end(body);
  } catch {
    res.writeHead(404, { 'content-type': 'text/plain' });
    return res.end('Not found');
  }
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  if (url.pathname.startsWith('/api/')) return handleApi(req, res, url);
  return handleStatic(res, url.pathname);
});

// Check every 30 minutes so a new day's news appears automatically (local only).
async function dailyTick() {
  try { await getPool(todayKey()); } catch (err) { console.error('[gist] daily build failed:', err); }
}
setInterval(dailyTick, 30 * 60 * 1000).unref();

server.listen(PORT, () => {
  console.log(`Gist is running at http://localhost:${PORT}`);
  console.log(process.env.GEMINI_API_KEY ? 'AI summaries: ON (Gemini)' : 'AI summaries: OFF (set GEMINI_API_KEY for kid-friendly rewrites)');
  dailyTick();
});
