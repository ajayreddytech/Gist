// Keeps each day's ranked news in Cloud Firestore, so nothing is kept on the app or the server disk.
// Layout:
//   pools/{date}-h{hours}            summary of the pool (date, hours, generatedAt, summaryMode, errors, chunks)
//   pools/{date}-h{hours}/chunks/NN  a block of up to CHUNK_SIZE stories (Firestore caps each document at 1 MB)
// The summary document is written last, so a half-written pool is never read.
import { getJson, setJson, listJson, deleteDoc } from './firestore.js';
import { buildPool } from './pipeline.js';
import { DEFAULT_PREFS } from '../public/select.js';

const CHUNK_SIZE = 60;
const KEEP_DAYS = 7;

const building = new Map(); // cacheKey -> Promise (so concurrent requests share one build)

export function todayKey(tz = process.env.GIST_TZ || 'America/Toronto') {
  // en-CA formats as YYYY-MM-DD
  return new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
}

async function readPool(cacheKey) {
  const meta = await getJson(`pools/${cacheKey}`);
  if (!meta) return null;
  const chunks = (await listJson(`pools/${cacheKey}/chunks`)).sort((a, b) => a.id.localeCompare(b.id));
  if (chunks.length !== meta.chunks) return null; // incomplete: rebuild it
  return { ...meta, stories: chunks.flatMap((c) => c.json || []) };
}

async function writePool(cacheKey, pool) {
  const chunks = Math.ceil(pool.stories.length / CHUNK_SIZE) || 0;
  for (let i = 0; i < chunks; i++) {
    const part = pool.stories.slice(i * CHUNK_SIZE, (i + 1) * CHUNK_SIZE);
    await setJson(`pools/${cacheKey}/chunks/${String(i).padStart(3, '0')}`, part);
  }
  const { stories, ...meta } = pool;
  await setJson(`pools/${cacheKey}`, { ...meta, chunks, storyCount: stories.length });
}

export async function getPool(key, { force = false, hours = DEFAULT_PREFS.hours } = {}) {
  const cacheKey = `${key}-h${hours}`;
  if (building.has(cacheKey)) return building.get(cacheKey);

  const job = (async () => {
    if (!force) {
      const saved = await readPool(cacheKey);
      if (saved) return saved;
    }
    console.log(`[gist] Building news pool for ${cacheKey} ...`);
    const pool = await buildPool(key, hours);
    await writePool(cacheKey, pool);
    console.log(`[gist] Pool saved: ${pool.stories.length} stories, summaries: ${pool.summaryMode}`);
    await pruneOld(key).catch((err) => console.error('[gist] prune failed:', err.message));
    return pool;
  })().finally(() => building.delete(cacheKey));

  building.set(cacheKey, job);
  return job;
}

// Deletes saved pools older than KEEP_DAYS.
export async function pruneOld(today) {
  const cutoff = new Date(`${today}T00:00:00Z`);
  cutoff.setUTCDate(cutoff.getUTCDate() - KEEP_DAYS);
  const cutoffKey = cutoff.toISOString().slice(0, 10);
  for (const doc of await listJson('pools')) {
    if (!doc.json || doc.json.date >= cutoffKey) continue;
    for (const chunk of await listJson(`pools/${doc.id}/chunks`)) {
      await deleteDoc(`pools/${doc.id}/chunks/${chunk.id}`);
    }
    await deleteDoc(`pools/${doc.id}`);
  }
}
