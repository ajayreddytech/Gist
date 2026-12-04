import { askAboutStory } from '../lib/ask.js';
import { sendJson, readJson } from '../lib/http.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return sendJson(res, 405, { error: 'Method not allowed' });
  try {
    const { story, question } = await readJson(req);
    const q = String(question || '').trim().slice(0, 400);
    if (!q) return sendJson(res, 400, { error: 'Type a question first.' });
    if (!story || typeof story !== 'object') return sendJson(res, 400, { error: 'No story selected.' });
    return sendJson(res, 200, await askAboutStory(story, q));
  } catch (err) {
    console.error('[gist] ask failed:', err);
    return sendJson(res, 500, { error: err.message || 'Could not answer' });
  }
}
