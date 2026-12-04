import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sanitizePrefs, selectCards, matchesPrefs, DEFAULT_PREFS, MAX_COUNT } from '../public/select.js';

const regionIds = ['canada', 'toronto', 'india', 'world', 'ontario'];
const topicIds = ['top', 'politics', 'sports', 'technology'];

const stories = [
  { id: 'a', title: 'Budget passes', description: '', regions: ['world', 'canada'], topics: ['politics'], confirmedBy: 3, score: 50 },
  { id: 'b', title: 'Raptors win', description: '', regions: ['world', 'toronto', 'canada'], topics: ['sports'], confirmedBy: 1, score: 40 },
  { id: 'c', title: 'Chip launch', description: '', regions: ['world', 'india'], topics: ['technology'], confirmedBy: 1, score: 30 },
  { id: 'd', title: 'Local story', description: '', regions: ['world', 'toronto'], topics: [], confirmedBy: 2, score: 20 },
];

test('sanitizePrefs keeps valid values and clamps the count', () => {
  const p = sanitizePrefs({ regions: ['canada', 'nope'], topics: ['sports', 'bogus'], count: 999 }, { regionIds, topicIds });
  assert.deepEqual(p.regions, ['canada']);
  assert.deepEqual(p.topics, ['sports']);
  assert.equal(p.count, MAX_COUNT);
  assert.equal(sanitizePrefs({ count: 0 }, { regionIds, topicIds }).count, 1);
});

test('no categories chosen means every story in the region, most important first', () => {
  const r = selectCards(stories, sanitizePrefs({ count: 5 }, { regionIds, topicIds }), 'world');
  assert.deepEqual(r.items.map((s) => s.id), ['a', 'b', 'c', 'd']);
});

test('chosen categories filter strictly: only matching stories appear', () => {
  const prefs = sanitizePrefs({ topics: ['sports'], count: 5 }, { regionIds, topicIds });
  const r = selectCards(stories, prefs, 'world');
  assert.deepEqual(r.items.map((s) => s.id), ['b']);
  assert.equal(r.available, 1);
});

test('Must-know headlines means stories confirmed by 2+ outlets', () => {
  const prefs = sanitizePrefs({ topics: ['top'], count: 5 }, { regionIds, topicIds });
  assert.deepEqual(selectCards(stories, prefs, 'world').items.map((s) => s.id), ['a', 'd']);
});

test('multiple categories combine and the count limits the list', () => {
  const prefs = sanitizePrefs({ topics: ['politics', 'technology'], count: 1 }, { regionIds, topicIds });
  const r = selectCards(stories, prefs, 'world');
  assert.deepEqual(r.items.map((s) => s.id), ['a']);
  assert.equal(r.available, 2);
});

test('a region only shows its own stories', () => {
  const r = selectCards(stories, sanitizePrefs({ count: 5 }, { regionIds, topicIds }), 'india');
  assert.deepEqual(r.items.map((s) => s.id), ['c']);
});

test('defaults cover Canada, Toronto, India and World', () => {
  assert.deepEqual(DEFAULT_PREFS.regions, ['canada', 'toronto', 'india', 'world']);
});

test('time frame is kept only if it is one of the allowed choices', () => {
  assert.equal(sanitizePrefs({ hours: 168 }, { regionIds, topicIds }).hours, 168);
  assert.equal(sanitizePrefs({ hours: 336 }, { regionIds, topicIds }).hours, 336);
  assert.equal(sanitizePrefs({ hours: 8761 }, { regionIds, topicIds }).hours, 48);
  assert.equal(sanitizePrefs({}, { regionIds, topicIds }).hours, 48);
});
