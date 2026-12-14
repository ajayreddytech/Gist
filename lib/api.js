// The API routes, shared by the local server (local-server.js) and the Vercel functions (api/).
import { getPool, refreshPool, todayKey } from './store.js';
import { TOPICS } from './topics.js';
import { REGIONS, REGION_GROUPS } from './regions.js';
import { SOURCES } from './sources.js';
import { normalizeHours } from '../public/select.js';
import { siteStories } from './sites.js';
import { personStories, cleanNames } from './people.js';
import { archiveStories, usesArchive } from './archive.js';

export function metaPayload() {
  return {
    regions: REGIONS.map(({ id, label, group }) => ({ id, label, group })),
    regionGroups: REGION_GROUPS,
    topics: TOPICS.map(({ id, label }) => ({ id, label })),
    timezone: process.env.GIST_TZ || 'America/Toronto',
    sources: SOURCES.map(({ id, name, regions, trust }) => ({ id, name, regions, trust })),
  };
}

// Today's stories published within the reader's time frame, plus the reader's own feeds (if any are switched on).
// Time frames longer than the daily feeds keep also search the web for older news (see archive.js).
export async function newsPayload(hours, siteUrls = [], personNames = [], places = [], topics = []) {
  const key = todayKey();
  const frame = normalizeHours(hours);
  const pool = await getPool(key);
  const cutoff = Date.now() - frame * 36e5;
  const mine = siteUrls.length ? await siteStories(siteUrls, frame) : { stories: [], errors: [] };
  const people = personNames.length ? await personStories(cleanNames(personNames), frame) : { stories: [], errors: [] };
  const older = usesArchive(frame) ? await archiveStories({ hours: frame, places, topics }).catch((err) => { console.error('[gist] archive failed', err); return []; }) : [];
  const poolStories = pool.stories.filter((s) => Date.parse(s.published) >= cutoff);
  const have = new Set(poolStories.map((s) => s.link));
  return {
    date: key,
    hours: frame,
    generatedAt: pool.generatedAt,
    summaryMode: pool.summaryMode,
    errors: [...(pool.errors || []), ...mine.errors, ...people.errors],
    stories: [...poolStories, ...older.filter((s) => !have.has(s.link)), ...mine.stories, ...people.stories],
  };
}

export async function refreshPayload() {
  const pool = await refreshPool(todayKey());
  return { ok: true, generatedAt: pool.generatedAt, summaryMode: pool.summaryMode, errors: pool.errors };
}
