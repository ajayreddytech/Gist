import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseFeed } from '../lib/rss.js';
import { topicsFor, keywordSet, overlap } from '../lib/topics.js';
import { SOURCES } from '../lib/sources.js';
import { REGIONS } from '../lib/regions.js';

test('parses RSS 2.0 items with CDATA, entities and dates', () => {
  const xml = `<rss><channel><item>
    <title><![CDATA[Rain &amp; snow expected in Toronto]]></title>
    <link>https://www.example.com/a</link>
    <description>&lt;p&gt;Cold &amp;amp; wet.&lt;/p&gt;</description>
    <pubDate>Wed, 03 Dec 2026 12:00:00 GMT</pubDate>
  </item></channel></rss>`;
  const [item] = parseFeed(xml);
  assert.equal(item.title, 'Rain & snow expected in Toronto');
  assert.equal(item.link, 'https://www.example.com/a');
  assert.equal(item.description, 'Cold & wet.');
  assert.equal(item.published, '2026-12-03T12:00:00.000Z');
});

test('parses Atom entries with href links', () => {
  const xml = `<feed><entry><title>Hello</title><link href="https://x.org/hi"/><summary>Sum</summary><updated>2026-01-02T03:04:05Z</updated></entry></feed>`;
  const [item] = parseFeed(xml);
  assert.equal(item.link, 'https://x.org/hi');
  assert.equal(item.description, 'Sum');
});

test('drops items without a title or a valid link', () => {
  const xml = `<rss><item><title></title><link>https://a.b</link></item><item><title>No link</title></item></rss>`;
  assert.equal(parseFeed(xml).length, 0);
});

test('assigns topics from words', () => {
  assert.ok(topicsFor('Parliament votes on new budget').includes('politics'));
  assert.ok(topicsFor('Raptors win in overtime').includes('sports'));
  assert.deepEqual(topicsFor('Something unrelated happened'), []);
});

test('the same story from two outlets overlaps; different stories do not', () => {
  const a = keywordSet('Ford government seeks to rewrite Greenbelt law');
  const b = keywordSet('Greenbelt law rewrite sought by Ford government');
  const c = keywordSet('Raptors win overtime thriller');
  assert.ok(overlap(a, b) >= 0.6);
  assert.ok(overlap(a, c) < 0.6);
});

test('every source has known regions, a URL and a weight', () => {
  const known = new Set(REGIONS.map((r) => r.id));
  for (const s of SOURCES) {
    assert.ok(s.regions.length > 0 && s.regions.every((r) => known.has(r)), s.id);
    assert.match(s.url, /^https:\/\//, s.id);
    assert.equal(typeof s.weight, 'number', s.id);
  }
});
