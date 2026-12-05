// Keeps each day's ranked news in Cloud Firestore, so nothing is kept on the app or the server disk.
// Layout:
//   pools/{date}            summary of the pool (date, hours, generatedAt, summaryMode, errors, chunks)
//   pools/{date}/chunks/NN  a block of up to CHUNK_SIZE stories (Firestore caps each document at 1 MB)
// The summary document is written last, so a half-written pool is never read.
// One pool per day covers POOL_HOURS. Each reader's time frame is applied when the news is read,
// so changing the time frame never triggers a new build.
import { getJson, setJson, listJson, deleteDoc } from './firestore.js';
import { buildPool } from './pipeline.js';

export const POOL_HOURS = 168;
const CHUNK_SIZE = 60;
const KEEP_DAYS = 7;

const building = new Map(); // date -> Promise (so concurrent requests share one build)
let recent = null;          // { key, pool }: today's pool, kept in memory on a warm server

export function todayKey(tz = process.env.GIST_TZ || 'America/Toronto') {
  // en-CA formats as YYYY-MM-DD
  return new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
}

async function readPool(key) {
  const meta = await getJson(`pools/${key}`);
  if (!meta) return null;
  const chunks = (await listJson(`pools/${key}/chunks`)).sort((a, b) => a.id.localeCompare(b.id));
  if (chunks.length !== meta.chunks) return null; // incomplete: rebuild it
  return { ...meta, stories: chunks.flatMap((c) => c.json || []) };
}

async function writePool(key, pool) {
  const chunks = Math.ceil(pool.stories.length / CHUNK_SIZE) || 0;
  for (let i = 0; i < chunks; i++) {
    const part = pool.stories.slice(i * CHUNK_SIZE, (i + 1) * CHUNK_SIZE);
    await setJson(`pools/${key}/chunks/${String(i).padStart(3, '0')}`, part);
  }
  for (const c of await listJson(`pools/${key}/chunks`)) {
    if (Number(c.id) >= chunks) await deleteDoc(`pools/${key}/chunks/${c.id}`); // left over from a bigger pool
  }
  const { stories, ...meta } = pool;
  await setJson(`pools/${key}`, { ...meta, chunks, storyCount: stories.length });
}

export async function getPool(key, { force = false, refresh = false } = {}) {
  if (!force && !refresh && recent?.key === key) return recent.pool;
  if (building.has(key)) return building.get(key);

  const job = (async () => {
    if (refresh) {
      const previous = recent?.key === key ? recent.pool : await readPool(key);
      console.log(`[gist] Refreshing news pool for ${key} ...`);
      const pool = await buildPool(key, POOL_HOURS, previous);
      await writePool(key, pool);
      recent = { key, pool };
      return pool;
    }
    if (!force) {
      const saved = await readPool(key);
      if (saved) {
        recent = { key, pool: saved };
        return saved;
      }
    }
    console.log(`[gist] Building news pool for ${key} ...`);
    const pool = await buildPool(key, POOL_HOURS);
    await writePool(key, pool);
    recent = { key, pool };
    console.log(`[gist] Pool saved: ${pool.stories.length} stories, summaries: ${pool.summaryMode}`);
    await pruneOld(key).catch((err) => console.error('[gist] prune failed:', err.message));
    return pool;
  })().finally(() => building.delete(key));

  building.set(key, job);
  return job;
}

// Fetches the trusted feeds again and adds what is new. Skipped if the news was refreshed in the last 5 minutes.
export async function refreshPool(key) {
  const current = recent?.key === key ? recent.pool : await readPool(key);
  if (current && Date.now() - Date.parse(current.generatedAt) < 5 * 60e3) return current;
  return getPool(key, { refresh: true });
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
