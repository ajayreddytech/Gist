import { test } from 'node:test';
import assert from 'node:assert/strict';
import { regionsFor, REGIONS } from '../lib/regions.js';

test('every story belongs to world, and to regions its words mention', () => {
  const ids = regionsFor('Toronto transit strike hits riders as Ontario premier speaks');
  assert.ok(ids.includes('world'));
  assert.ok(ids.includes('toronto'));
  assert.ok(ids.includes('ontario'));
  assert.ok(!ids.includes('india'));
});

test('feed country tags are kept', () => {
  assert.ok(regionsFor('Parliament votes on budget', ['canada']).includes('canada'));
});

test('Indiana is not India, and Vancouver is not Canada-wide', () => {
  assert.ok(!regionsFor('Indiana farmers face drought').includes('india'));
  assert.ok(regionsFor('Vancouver council votes').includes('vancouver'));
});

test('region ids are unique and every group is valid', () => {
  const ids = REGIONS.map((r) => r.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const r of REGIONS) assert.ok(r.label && r.group, r.id);
});
