// The three API routes, shared by the local server (local-server.js) and the Vercel functions (api/).
import { getPool, todayKey } from './store.js';
import { TOPICS, MUST_KNOW } from './topics.js';
import { REGIONS, REGION_GROUPS } from './regions.js';
import { SOURCES } from './sources.js';

export function metaPayload() {
  return {
    regions: REGIONS.map(({ id, label, group }) => ({ id, label, group })),
    regionGroups: REGION_GROUPS,
    topics: [MUST_KNOW, ...TOPICS.map(({ id, label }) => ({ id, label }))],
    timezone: process.env.GIST_TZ || 'America/Toronto',
    sources: SOURCES.map(({ id, name, regions, trust }) => ({ id, name, regions, trust })),
  };
}

export async function newsPayload() {
  const key = todayKey();
  const pool = await getPool(key);
  return {
    date: key,
    generatedAt: pool.generatedAt,
    summaryMode: pool.summaryMode,
    errors: pool.errors,
    stories: pool.stories,
  };
}

export async function refreshPayload() {
  const pool = await getPool(todayKey(), { force: true });
  return { ok: true, generatedAt: pool.generatedAt, summaryMode: pool.summaryMode, errors: pool.errors };
}
