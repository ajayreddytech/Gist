import { test } from 'node:test';
import assert from 'node:assert/strict';
import { simplifyStory } from '../lib/simplify.js';

test('swaps hard words for plain ones and keeps sentence case', () => {
  const s = simplifyStory({
    title: 'Government announces new legislation amid protests',
    description: 'The government announced new legislation. However, critics said it was unfair.',
    outlets: ['BBC News'],
  });
  assert.equal(s.headline, 'Government says new law during protests');
  assert.match(s.whatHappened, /^The government said new law\. But critics said it was unfair\./);
  assert.equal(s.whyItMatters, '');
  assert.equal(s.mode, 'basic');
});

test('removes brackets, quote marks and HTML entities', () => {
  const s = simplifyStory({
    title: 'Live: Team &amp; coach speak',
    description: 'The coach said “we played well” (in the rain) and the team agreed &amp; smiled today.',
    outlets: ['CBC News'],
  });
  assert.equal(s.headline, 'Team & coach speak');
  assert.equal(s.whatHappened, 'The coach said we played well and the team agreed & smiled today.');
});

test('uses a safe message when the outlet gave no description', () => {
  const s = simplifyStory({ title: 'Something happened', description: '', outlets: ['NPR'] });
  assert.equal(s.headline, 'Something happened');
  assert.match(s.whatHappened, /Read original/);
});

test('never returns more than the size limits', () => {
  const long = 'Word '.repeat(300) + '.';
  const s = simplifyStory({ title: 'x '.repeat(200), description: long, outlets: ['NPR'] });
  assert.ok(s.whatHappened.length <= 283);
  assert.ok(s.headline.length <= 123);
});
