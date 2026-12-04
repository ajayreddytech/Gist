import { metaPayload } from '../lib/api.js';
import { sendJson } from '../lib/http.js';

export default function handler(req, res) {
  if (req.method !== 'GET') return sendJson(res, 405, { error: 'Method not allowed' });
  return sendJson(res, 200, metaPayload());
}
