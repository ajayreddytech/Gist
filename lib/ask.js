// Answers a reader's question about one story. Before answering, it reads the full article
// (from the story's link) and searches the web (Google Search grounding) to check the facts.
import { modelChain } from './summarize.js';
import { fetchArticleText } from './article.js';

const SYSTEM = `You answer a reader's question while they read a news card. The question may be about the card's story, about something mentioned in it, about the news behind it, or a general question about the news or the world. Answer every question; never refuse because it is "not related" to the story.
How to work:
- If the question is about the STORY, use the STORY and the ARTICLE TEXT first.
- If the question is wider (people, places, terms, background, what came before, what may happen next, or other news), answer it fully using the web search results. Say it is background when the story itself does not cover it.
- Use the web search results to confirm facts and fill in context.
- If sources disagree, or a fact cannot be confirmed, say so with the words "Not confirmed:".
- Never invent quotes, numbers, names, dates or sources.
Answer format:
- Start with the direct answer in one or two short sentences.
- Add at most three more short sentences of useful context when needed. Keep the whole answer under 80 words.
- Write so anyone can follow it at once: short sentences, everyday words. If a hard term is needed, explain it in a few words in brackets.
- No headings, no bullet lists, no preamble such as "Based on the story".`;

function storyContext(story) {
  const lines = [
    `Headline: ${story.title || ''}`,
    `Sources: ${(story.outlets || []).join(', ') || 'unknown'}`,
    `Link: ${story.link || 'none'}`,
    `Summary: ${story.summary?.whatHappened || ''}`,
  ];
  if (story.summary?.whyItMatters) lines.push(`Why it matters: ${story.summary.whyItMatters}`);
  if (story.description) lines.push(`Original description: ${story.description}`);
  return lines.join('\n');
}

async function callGemini(model, key, body) {
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: 'POST',
    signal: AbortSignal.timeout(25000),
    headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
    body,
  });
  if (!res.ok) throw new Error(`${model} HTTP ${res.status}`);
  return res.json();
}

export async function askAboutStory(story, question) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error('AI questions are not set up yet (GEMINI_API_KEY is missing).');
  const article = await fetchArticleText(story.link);
  const prompt = `STORY\n${storyContext(story)}\n\nARTICLE TEXT\n${article || '(could not be read; rely on the story and web search)'}\n\nQUESTION\n${question}`;
  const base = {
    systemInstruction: { parts: [{ text: SYSTEM }] },
    contents: [{ role: 'user', parts: [{ text: prompt }] }],
    generationConfig: { temperature: 0.2, maxOutputTokens: 320 },
  };
  const attempts = [
    ...modelChain().map((model) => ({ model, body: { ...base, tools: [{ google_search: {} }] } })),
    ...modelChain().map((model) => ({ model, body: base })), // fallback without web search
  ];
  let lastError = 'no model answered';
  for (const { model, body } of attempts) {
    try {
      const data = await callGemini(model, key, JSON.stringify(body));
      const text = (data.candidates?.[0]?.content?.parts || []).map((p) => p.text || '').join('').trim();
      if (!text) throw new Error(`${model} returned no text`);
      const sources = (data.candidates?.[0]?.groundingMetadata?.groundingChunks || [])
        .map((c) => c.web)
        .filter((w) => w?.uri)
        .slice(0, 4)
        .map((w) => ({ title: w.title || w.domain || 'Source', url: w.uri }));
      return { answer: text, model, sources, checkedArticle: Boolean(article) };
    } catch (err) {
      lastError = err.message;
      console.error(`[gist] ask: ${err.message} — trying next option`);
    }
  }
  throw new Error(`Could not get a checked answer right now (${lastError}). Try again in a moment.`);
}
