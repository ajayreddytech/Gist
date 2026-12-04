// Keeps today's ranked pool. Locally it is saved in data/. On Vercel the project folder is
// read-only, so it is saved in the temporary folder (/tmp), which lasts while the function instance is warm.
import { readFile, writeFile, readdir, unlink, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { buildPool } from './pipeline.js';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
export const DATA_DIR = process.env.VERCEL ? join(tmpdir(), 'gist-data') : join(ROOT, 'data');
const KEEP_DAYS = 7;
const SCHEMA = 'v2'; // bump when the pool format changes, so old files are ignored

const pools = new Map();     // dateKey -> pool (in memory)
const building = new Map();  // dateKey -> Promise (so concurrent requests share one build)

export function todayKey(tz = process.env.GIST_TZ || 'America/Toronto') {
  // en-CA formats as YYYY-MM-DD
  return new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
}

export async function getPool(key, { force = false } = {}) {
  if (!force && pools.has(key)) return pools.get(key);
  if (building.has(key)) return building.get(key);

  const job = (async () => {
    await mkdir(DATA_DIR, { recursive: true });
    const file = join(DATA_DIR, `pool-${SCHEMA}-${key}.json`);
    if (!force && existsSync(file)) {
      const pool = JSON.parse(await readFile(file, 'utf8'));
      pools.set(key, pool);
      return pool;
    }
    console.log(`[gist] Building news pool for ${key} ...`);
    const pool = await buildPool(key);
    await writeFile(file, JSON.stringify(pool));
    pools.set(key, pool);
    console.log(`[gist] Pool ready: ${pool.stories.length} stories, summaries: ${pool.summaryMode}`);
    await pruneOld();
    return pool;
  })().finally(() => building.delete(key));

  building.set(key, job);
  return job;
}

async function pruneOld() {
  const files = (await readdir(DATA_DIR)).filter((f) => f.startsWith(`pool-${SCHEMA}-`)).sort();
  for (const f of files.slice(0, -KEEP_DAYS)) {
    await unlink(join(DATA_DIR, f)).catch(() => {});
  }
}
