// Answers a reader's question about one story. Before answering, it reads the full article
// (from the story's link) and searches the web (Google Search grounding) to check the facts.
import { modelChain } from './summarize.js';

const SYSTEM = `You answer a reader's question about one news story.
How to work:
- Read the STORY and the ARTICLE TEXT first. Use them as the main source.
- Use the web search results to confirm the facts and to fill in context the article leaves out.
- If sources disagree, or the facts cannot be confirmed, say so with the words "Not confirmed:".
- Never invent quotes, numbers, names, dates or sources.
Answer format:
- Start with the direct answer in one or two short sentences, under 40 words in total.
- Write so anyone can follow it at once: short sentences, everyday words, no jargon. If a hard term is needed, explain it in a few words in brackets.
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

// Best effort: reads the readable text of the article page. Returns '' if the page cannot be read.
export async function fetchArticleText(url) {
  if (!url || !/^https?:\/\//.test(url)) return '';
  try {
    const res = await fetch(url, {
      signal: AbortSignal.timeout(6000),
      headers: { 'User-Agent': 'Gist/1.0 (news reader)', Accept: 'text/html' },
      redirect: 'follow',
    });
    if (!res.ok) return '';
    const html = await res.text();
    const text = html
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'")
      .replace(/\s+/g, ' ')
      .trim();
    return text.slice(0, 6000);
  } catch {
    return '';
  }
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
    generationConfig: { temperature: 0.1, maxOutputTokens: 160 },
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
