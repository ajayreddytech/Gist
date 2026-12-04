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

test('parses a Gemini response into summaries', async () => {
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

test('a rate-limited model hands the batch to the next model in the chain', async () => {
  process.env.GEMINI_API_KEY = 'test';
  process.env.GIST_MODELS = 'model-a,model-b';
  const realFetch = globalThis.fetch;
  const seen = [];
  globalThis.fetch = async (url) => {
    const model = url.match(/models\/([^:]+):/)[1];
    seen.push(model);
    if (model === 'model-a') return new Response('{"error":"quota"}', { status: 429 });
    const text = '[{"id":"abc","headline":"Dogs win","whatHappened":"Dogs won.","whyItMatters":""}]';
    return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text }] } }] }), { status: 200 });
  };
  try {
    const r = await summarizeStories(stories);
    assert.equal(r.mode, 'ai');
    assert.deepEqual(seen, ['model-a', 'model-b']);
    assert.equal(r.summaries.get('abc').headline, 'Dogs win');
  } finally {
    globalThis.fetch = realFetch;
    delete process.env.GEMINI_API_KEY;
    delete process.env.GIST_MODELS;
  }
});

test('a model that does not exist is skipped for the rest of the run', async () => {
  process.env.GEMINI_API_KEY = 'test';
  process.env.GIST_MODELS = 'gone-model,good-model';
  const realFetch = globalThis.fetch;
  const seen = [];
  globalThis.fetch = async (url) => {
    const model = url.match(/models\/([^:]+):/)[1];
    seen.push(model);
    if (model === 'gone-model') return new Response('{"error":"not found"}', { status: 404 });
    const text = '[{"id":"abc","headline":"Dogs win","whatHappened":"Dogs won.","whyItMatters":""}]';
    return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text }] } }] }), { status: 200 });
  };
  try {
    const many = Array.from({ length: 13 }, (_, i) => ({ id: 's' + i, title: 'Story ' + i, description: 'x', outlets: ['NPR'] }));
    await summarizeStories(many); // 13 stories = 2 batches
    // Both batches run at once, so the missing model may be tried by each before it is marked unavailable.
    assert.ok(seen.filter((m) => m === 'gone-model').length <= 2, 'gone-model tried at most once per batch');
    assert.equal(seen.filter((m) => m === 'good-model').length, 2, 'each batch is answered by good-model');
  } finally {
    globalThis.fetch = realFetch;
    delete process.env.GEMINI_API_KEY;
    delete process.env.GIST_MODELS;
  }
});
