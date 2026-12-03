// Writes the kid-friendly cards using Google Gemini (free tier via Google AI Studio).
//
// If GEMINI_API_KEY is set, Gemini rewrites each story in very simple words,
// using ONLY the headline and the outlet's own summary (no invented facts).
// Without a key, Gist falls back to the outlet's own first sentences (see pipeline.js).

const MODEL = process.env.GIST_MODEL || 'gemini-2.5-flash';
const API_URL = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`;
const BATCH = 12;

const SYSTEM = `You rewrite news for a 10-year-old reader.
Rules:
- Use ONLY the facts in the story text you are given. Never add facts, guesses, names or numbers.
- Use short sentences and everyday words. Explain hard words in brackets if they must stay.
- "headline": one short, plain sentence (max 12 words).
- "whatHappened": 1-2 short sentences saying what happened.
- "whyItMatters": 1 short sentence on why people should care. If the text does not say, write "".
- Be neutral. Do not take sides or use scary words to get attention.
Return ONLY a JSON array, no other text: [{"id": "...", "headline": "...", "whatHappened": "...", "whyItMatters": "..."}]`;

// Calls Gemini for one batch. Retries once on rate limits and server errors.
async function callGemini(key, chunk) {
  const payload = chunk.map((s) => ({
    id: s.id,
    headline: s.title,
    sources: s.outlets,
    text: s.description,
  }));
  const request = () => fetch(API_URL, {
    method: "POST",
    signal: AbortSignal.timeout(90000),
    headers: {
      "content-type": "application/json",
      "x-goog-api-key": key,
    },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: SYSTEM }] },
      contents: [{ role: "user", parts: [{ text: JSON.stringify(payload) }] }],
      generationConfig: {
        responseMimeType: "application/json",
        temperature: 0.3,
      },
    }),
  });

  let res = await request();
  if (res.status === 429 || res.status >= 500) {
    await new Promise((r) => setTimeout(r, 2000));
    res = await request();
  }
  if (!res.ok) throw new Error(`Gemini API HTTP ${res.status}: ${(await res.text()).slice(0, 200)}`);

  const data = await res.json();
  const text = data.candidates?.[0]?.content?.parts?.map((p) => p.text || "").join("") ?? "";
  const parsed = JSON.parse(text.slice(text.indexOf("["), text.lastIndexOf("]") + 1));
  const out = new Map();
  for (const p of parsed) {
    if (!p?.id) continue;
    out.set(p.id, {
      headline: String(p.headline || "").slice(0, 160),
      whatHappened: String(p.whatHappened || "").slice(0, 400),
      whyItMatters: String(p.whyItMatters || "").slice(0, 300),
      mode: "ai",
    });
  }
  return out;
}

// Returns { mode, summaries }. Stories missing from "summaries" must be filled by the
// offline simplifier (see simplify.js). A failing batch only affects its own stories.
export async function summarizeStories(stories) {
  const key = process.env.GEMINI_API_KEY;
  const summaries = new Map();
  if (!key || stories.length === 0) return { mode: "basic", summaries };

  for (let i = 0; i < stories.length; i += BATCH) {
    const chunk = stories.slice(i, i + BATCH);
    try {
      for (const [id, sum] of await callGemini(key, chunk)) summaries.set(id, sum);
    } catch (err) {
      console.error("[gist] AI batch failed, using offline simplifier for these stories:", err.message);
    }
  }
  return { mode: summaries.size > 0 ? "ai" : "basic", summaries };
}
