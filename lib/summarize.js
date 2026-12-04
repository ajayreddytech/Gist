// Writes the summary cards using Google Gemini (free tier via Google AI Studio).
//
// If GEMINI_API_KEY is set, Gemini rewrites each story in very simple words,
// using ONLY the headline and the outlet's own summary (no invented facts).
//
// Models are tried in order, fastest first. If one is rate-limited, unavailable, or
// returns something unreadable, the next model in the chain takes the batch.
// If every model fails, the stories fall back to the offline simplifier (see simplify.js).

// Fastest first. Override with GIST_MODELS="model-a,model-b" (comma separated).
export const DEFAULT_MODELS = [
  'gemini-3.5-flash-lite', // fastest, most cost-effective 3.5 model
  'gemini-3.1-flash-lite', // stable, fast, lower cost
  'gemini-3.6-flash',      // balanced speed and quality
  'gemini-2.5-flash-lite', // older fast model; access may be limited to past 2.5 users
];

export function modelChain() {
  const fromEnv = (process.env.GIST_MODELS || '').split(',').map((m) => m.trim()).filter(Boolean);
  return fromEnv.length ? fromEnv : DEFAULT_MODELS;
}

const BATCH = 12;
const PARALLEL = 4; // batches sent to Gemini at the same time
const TIMEOUT_MS = 25000;
const BUDGET_MS = Number(process.env.GIST_AI_BUDGET_MS) || 35000; // stop asking Gemini after this, so the build always finishes

const SYSTEM = `You rewrite news for a general adult reader.
Rules:
- Use ONLY the facts in the story text you are given. Never add facts, guesses, names or numbers.
- Use short sentences and everyday words. Explain hard words in brackets if they must stay.
- "headline": one short, plain sentence (max 12 words).
- "whatHappened": ONE short plain sentence, max 25 words, saying what happened. Summarize in your own words; do not copy the text.
- "whyItMatters": 1 short sentence on why people should care. If the text does not say, write "".
- Be neutral. Do not take sides or use scary words to get attention.
- "details": up to 3 short items naming the specific things a reader would otherwise have to ask about. If the text says "a major project" or "a new law" without naming it, name the well-known examples only if you are certain of them. Otherwise leave it out. Never guess names, numbers or dates. Return [] when nothing is missing.
Return ONLY a JSON array, no other text: [{"id": "...", "headline": "...", "whatHappened": "...", "whyItMatters": "...", "details": ["..."]}]`;

class FatalKeyError extends Error {}

// One request to one model. Returns a Map of summaries, or throws.
async function callModel(model, key, chunk) {
  const payload = chunk.map((s) => ({
    id: s.id,
    headline: s.title,
    sources: s.outlets,
    text: s.description,
  }));
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
  const res = await fetch(url, {
    method: 'POST',
    signal: AbortSignal.timeout(TIMEOUT_MS),
    headers: {
      'content-type': 'application/json',
      'x-goog-api-key': key,
    },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: SYSTEM }] },
      contents: [{ role: 'user', parts: [{ text: JSON.stringify(payload) }] }],
      generationConfig: {
        responseMimeType: 'application/json',
        temperature: 0.3,
      },
    }),
  });

  if (!res.ok) {
    const body = (await res.text()).slice(0, 300);
    if (res.status === 400 && /API key/i.test(body)) throw new FatalKeyError(`Gemini rejected the API key: ${body}`);
    throw new Error(`${model} HTTP ${res.status}: ${body}`);
  }

  const data = await res.json();
  const text = data.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('') ?? '';
  const parsed = JSON.parse(text.slice(text.indexOf('['), text.lastIndexOf(']') + 1));
  const out = new Map();
  for (const p of parsed) {
    if (!p?.id) continue;
    out.set(p.id, {
      headline: String(p.headline || '').slice(0, 160),
      whatHappened: String(p.whatHappened || '').slice(0, 400),
      whyItMatters: String(p.whyItMatters || '').slice(0, 300),
      details: (Array.isArray(p.details) ? p.details : []).map((d) => String(d).slice(0, 160)).filter(Boolean).slice(0, 3),
      mode: 'ai',
    });
  }
  if (out.size === 0) throw new Error(`${model} returned no usable summaries`);
  return out;
}

// Tries each model in turn for one batch. Returns a Map, or an empty Map if all fail.
async function summarizeBatch(models, key, chunk, unavailable) {
  for (const model of models) {
    if (unavailable.has(model)) continue;
    try {
      return await callModel(model, key, chunk);
    } catch (err) {
      if (err instanceof FatalKeyError) throw err;
      // 404 / "not found" means this model is not available to this key: skip it for the rest of the run.
      if (/HTTP 404|not found|not supported/i.test(err.message)) unavailable.add(model);
      console.error(`[gist] ${err.message.split('\n')[0]} — trying next model`);
    }
  }
  return new Map();
}

// Returns { mode, summaries, model }. Stories missing from "summaries" must be filled by the
// offline simplifier. A failing batch only affects its own stories.
export async function summarizeStories(stories) {
  const key = process.env.GEMINI_API_KEY;
  const summaries = new Map();
  if (!key || stories.length === 0) return { mode: 'basic', summaries };

  const models = modelChain();
  const unavailable = new Set();
  try {
    const deadline = Date.now() + BUDGET_MS;
    const chunks = [];
    for (let i = 0; i < stories.length; i += BATCH) chunks.push(stories.slice(i, i + BATCH));
    // Run a few batches at once so many stories fit in the time budget.
    for (let i = 0; i < chunks.length; i += PARALLEL) {
      if (Date.now() > deadline) {
        console.error("[gist] AI time budget used up; remaining stories use the offline simplifier");
        break;
      }
      const group = chunks.slice(i, i + PARALLEL);
      const results = await Promise.all(group.map((chunk) => summarizeBatch(models, key, chunk, unavailable)));
      for (const map of results) for (const [id, sum] of map) summaries.set(id, sum);
    }
  } catch (err) {
    console.error('[gist] AI summaries stopped, using offline simplifier:', err.message);
    return { mode: summaries.size > 0 ? 'ai' : 'basic', summaries };
  }
  return { mode: summaries.size > 0 ? 'ai' : 'basic', summaries };
}
