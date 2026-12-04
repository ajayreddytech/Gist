// Daily job (see vercel.json): builds today's news for the default time frame and saves it to Firestore,
// so the first person to open the app in the morning gets it straight away.
import { getPool, todayKey } from '../lib/store.js';
import { sendJson } from '../lib/http.js';
import { DEFAULT_PREFS } from '../public/select.js';

export default async function handler(req, res) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.authorization !== `Bearer ${secret}`) {
    return sendJson(res, 401, { error: 'Not allowed' });
  }
  try {
    const pool = await getPool(todayKey(), { force: true, hours: DEFAULT_PREFS.hours });
    return sendJson(res, 200, { ok: true, date: todayKey(), stories: pool.stories.length, summaryMode: pool.summaryMode });
  } catch (err) {
    console.error('[gist] daily build failed:', err);
    return sendJson(res, 500, { error: err.message });
  }
}
