import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sanitizePrefs, selectCards, selectTopic, DEFAULT_PREFS, MAX_COUNT, SITES_ID } from '../public/select.js';

const regionIds = ['canada', 'toronto', 'india', 'world', 'ontario'];
const topicIds = ['politics', 'sports', 'technology'];
const opts = { regionIds, topicIds };

const stories = [
  { id: 'a', title: 'Budget passes', description: '', regions: ['world', 'canada'], topics: ['politics'], confirmedBy: 3, score: 50 },
  { id: 'b', title: 'Raptors win', description: '', regions: ['world', 'toronto', 'canada'], topics: ['sports'], confirmedBy: 1, score: 40 },
  { id: 'c', title: 'Chip launch', description: '', regions: ['world', 'india'], topics: ['technology'], confirmedBy: 2, score: 30 },
  { id: 'd', title: 'Local story', description: '', regions: ['world', 'toronto'], topics: [], confirmedBy: 2, score: 20 },
];

test('sanitizePrefs keeps valid values and clamps the count', () => {
  const p = sanitizePrefs({ regions: ['canada', 'nope'], topics: ['sports', 'bogus'], count: 999 }, opts);
  assert.deepEqual(p.regions, ['canada']);
  assert.equal(p.count, MAX_COUNT);
  assert.equal(sanitizePrefs({ count: 0 }, opts).count, 1);
});

test('Must-know is always on for places', () => {
  assert.equal(DEFAULT_PREFS.mustKnow, true);
  assert.equal(sanitizePrefs({}, opts).mustKnow, true);
  assert.equal(sanitizePrefs({ mustKnow: false }, opts).mustKnow, true);
});

test('a place shows only must-know stories (confirmed by 2+ outlets), most important first', () => {
  const r = selectCards(stories, sanitizePrefs({ count: 5 }, opts), 'world');
  assert.deepEqual(r.items.map((s) => s.id), ['a', 'c', 'd']);
  assert.equal(r.available, 3);
});

test('the count limits the list', () => {
  const r = selectCards(stories, sanitizePrefs({ count: 2 }, opts), 'world');
  assert.deepEqual(r.items.map((s) => s.id), ['a', 'c']);
  assert.equal(r.available, 3);
});

test('a place only shows its own stories', () => {
  const r = selectCards(stories, sanitizePrefs({ count: 5, mustKnow: false }, opts), 'india');
  assert.deepEqual(r.items.map((s) => s.id), ['c']);
});

test('my websites tab is not limited to must-know', () => {
  const mine = [{ id: 's1', title: 'Council news', regions: [SITES_ID], topics: [], confirmedBy: 1, score: 2 }];
  assert.equal(selectCards(mine, DEFAULT_PREFS, SITES_ID).items.length, 1);
});

test('a category tab shows must-know stories in that category from every region', () => {
  const r = selectTopic(stories, sanitizePrefs({ count: 5 }, opts), 'technology');
  assert.deepEqual(r.items.map((s) => s.id), ['c']);
  assert.equal(selectTopic(stories, sanitizePrefs({ count: 5 }, opts), 'sports').items.length, 0); // Raptors is confirmed by 1 outlet only
});

test('defaults cover Canada, Toronto, India and World', () => {
  assert.deepEqual(DEFAULT_PREFS.regions, ['canada', 'toronto', 'india', 'world']);
});

test('time frame is kept only if it is one of the allowed choices', () => {
  assert.equal(sanitizePrefs({ hours: 168 }, opts).hours, 168);
  assert.equal(sanitizePrefs({ hours: 16800 }, opts).hours, 16800); // 100 weeks
  assert.equal(sanitizePrefs({ hours: 100 * 8760 + 1 }, opts).hours, 48);
  assert.equal(sanitizePrefs({}, opts).hours, 48);
});

test('people and the tab order are kept, cleaned and de-duplicated', async () => {
  const { sanitizePeople, sanitizeOrder, PERSON_PREFIX, MAX_PEOPLE } = await import('../public/select.js');
  const people = sanitizePeople([{ name: '  Jane   Doe ', on: false }, { name: 'jane doe' }, { name: 'X' }, { name: 'Ann Lee' }]);
  assert.deepEqual(people, [{ name: 'Jane Doe', on: false }, { name: 'Ann Lee', on: true }]);
  assert.equal(sanitizePeople(Array.from({ length: 20 }, (_, i) => ({ name: 'Person ' + i }))).length, MAX_PEOPLE);
  assert.deepEqual(sanitizeOrder(['world', 'topic:sports', 'world', '']), ['world', 'topic:sports']);
  assert.deepEqual(sanitizePrefs({ people: [{ name: 'Jane Doe' }], order: ['canada'] }, opts).order, ['canada']);
  assert.equal(PERSON_PREFIX, 'person:');
});

test('a person tab shows their stories even when they are confirmed by one outlet', async () => {
  const { PERSON_PREFIX } = await import('../public/select.js');
  const mine = [{ id: 'p1', title: 'Jane Doe speaks', regions: [PERSON_PREFIX + 'Jane Doe'], topics: [], confirmedBy: 1, score: 2 }];
  assert.equal(selectCards(mine, DEFAULT_PREFS, PERSON_PREFIX + 'Jane Doe').items.length, 1);
});
