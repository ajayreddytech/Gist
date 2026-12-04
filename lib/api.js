// The three API routes, shared by the local server (local-server.js) and the Vercel functions (api/).
import { getPool, todayKey } from './store.js';
import { TOPICS, MUST_KNOW } from './topics.js';
import { REGIONS, REGION_GROUPS } from './regions.js';
import { SOURCES } from './sources.js';
import { normalizeHours } from '../public/select.js';

export function metaPayload() {
  return {
    regions: REGIONS.map(({ id, label, group }) => ({ id, label, group })),
    regionGroups: REGION_GROUPS,
    topics: [MUST_KNOW, ...TOPICS.map(({ id, label }) => ({ id, label }))],
    timezone: process.env.GIST_TZ || 'America/Toronto',
    sources: SOURCES.map(({ id, name, regions, trust }) => ({ id, name, regions, trust })),
  };
}

export async function newsPayload(hours) {
  const key = todayKey();
  const frame = normalizeHours(hours);
  const pool = await getPool(key, { hours: frame });
  return {
    date: key,
    hours: frame,
    generatedAt: pool.generatedAt,
    summaryMode: pool.summaryMode,
    errors: pool.errors,
    stories: pool.stories,
  };
}

export async function refreshPayload(hours) {
  const pool = await getPool(todayKey(), { force: true, hours: normalizeHours(hours) });
  return { ok: true, generatedAt: pool.generatedAt, summaryMode: pool.summaryMode, errors: pool.errors };
}
