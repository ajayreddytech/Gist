import { newsPayload } from '../lib/api.js';
import { sendJson } from '../lib/http.js';

export default async function handler(req, res) {
  if (req.method !== 'GET') return sendJson(res, 405, { error: 'Method not allowed' });
  try {
    const params = new URL(req.url, 'http://localhost').searchParams;
    return sendJson(res, 200, await newsPayload(Number(params.get('hours')), params.getAll('site'), params.getAll('person'), params.getAll('place'), params.getAll('topic')));
  } catch (err) {
    console.error('[gist] news failed:', err);
    return sendJson(res, 500, { error: err.message || 'Could not build today\'s news' });
  }
}
