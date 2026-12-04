// Answers a reader's question about the story on their card, using Gemini.
// It uses the same model order as the summaries (see summarize.js).
import { modelChain } from './summarize.js';

const SYSTEM = `You answer a reader's question about one news story, in plain language.
Rules:
- Give the direct answer first, in one or two short sentences, under 40 words in total.
- Use the story details when they answer the question.
- If the details do not answer it, give the proper, well-known fact you are confident about, and start that part with "Background:".
- Never invent quotes, numbers, names or dates. If you are not sure, say you are not sure.`;

function storyContext(story) {
  const lines = [
    `Headline: ${story.title || ''}`,
    `Sources: ${(story.outlets || []).join(', ') || 'unknown'}`,
    `Summary: ${story.summary?.whatHappened || ''}`,
  ];
  if (story.summary?.whyItMatters) lines.push(`Why it matters: ${story.summary.whyItMatters}`);
  if (story.description) lines.push(`Original description: ${story.description}`);
  return lines.join('\n');
}

export async function askAboutStory(story, question) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error('AI questions are not set up yet (GEMINI_API_KEY is missing).');
  const body = JSON.stringify({
    systemInstruction: { parts: [{ text: SYSTEM }] },
    contents: [{ role: 'user', parts: [{ text: `STORY\n${storyContext(story)}\n\nQUESTION\n${question}` }] }],
    generationConfig: { temperature: 0.2, maxOutputTokens: 120 },
  });
  let lastError = 'no model answered';
  for (const model of modelChain()) {
    try {
      const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: 'POST',
        signal: AbortSignal.timeout(25000),
        headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
        body,
      });
      if (!res.ok) throw new Error(`${model} HTTP ${res.status}`);
      const data = await res.json();
      const text = (data.candidates?.[0]?.content?.parts || []).map((p) => p.text || '').join('').trim();
      if (!text) throw new Error(`${model} returned no text`);
      return { answer: text, model };
    } catch (err) {
      lastError = err.message;
      console.error(`[gist] ask: ${err.message} — trying next model`);
    }
  }
  throw new Error(`Could not get an answer right now (${lastError}). Try again in a moment.`);
}
