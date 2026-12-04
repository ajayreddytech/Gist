import { refreshPayload } from '../lib/api.js';
import { sendJson } from '../lib/http.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return sendJson(res, 405, { error: 'Method not allowed' });
  try {
    return sendJson(res, 200, await refreshPayload());
  } catch (err) {
    console.error('[gist] refresh failed:', err);
    return sendJson(res, 500, { error: err.message || 'Refresh failed' });
  }
}
