import { test } from 'node:test';
import assert from 'node:assert/strict';
import { summarizeStories } from '../lib/summarize.js';

const stories = [{ id: 'abc', title: 'Dogs win prize', description: 'A long story.', outlets: ['CBC News'] }];

test('without a key, falls back to basic mode', async () => {
  delete process.env.GEMINI_API_KEY;
  const r = await summarizeStories(stories);
  assert.equal(r.mode, 'basic');
  assert.equal(r.summaries.size, 0);
});

test('parses a Gemini response into kid-friendly summaries', async () => {
  process.env.GEMINI_API_KEY = 'test';
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url, opts) => {
    assert.match(url, /generativelanguage\.googleapis\.com\/v1beta\/models\/.+:generateContent$/);
    assert.equal(opts.headers['x-goog-api-key'], 'test');
    const text = '[{"id":"abc","headline":"Dogs win a prize","whatHappened":"Some dogs won.","whyItMatters":"It is fun."}]';
    return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text }] } }] }), { status: 200 });
  };
  try {
    const r = await summarizeStories(stories);
    assert.equal(r.mode, 'ai');
    assert.equal(r.summaries.get('abc').headline, 'Dogs win a prize');
  } finally {
    globalThis.fetch = realFetch;
    delete process.env.GEMINI_API_KEY;
  }
});

test('a rejected key falls back to basic mode instead of crashing', async () => {
  process.env.GEMINI_API_KEY = 'bad-key';
  const realFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response('{"error":"API key not valid"}', { status: 400 });
  try {
    const r = await summarizeStories(stories);
    assert.equal(r.mode, 'basic');
  } finally {
    globalThis.fetch = realFetch;
    delete process.env.GEMINI_API_KEY;
  }
});
