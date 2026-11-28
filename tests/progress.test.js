import { test } from 'node:test';
import assert from 'node:assert/strict';
import { milestone, createFavorites } from '../src/game/progress.js';

test('milestones fire once, when the percentage is crossed', () => {
  assert.equal(milestone(0, 1, 4), 25);
  assert.equal(milestone(1, 2, 4), 50);
  assert.equal(milestone(2, 3, 4), 0);
  assert.equal(milestone(3, 4, 4), 100);
  assert.equal(milestone(0, 4, 4), 100); // several at once: report the highest
  assert.equal(milestone(4, 5, 4), 0);
});

test('favourites toggle and persist; broken storage is survivable', () => {
  const m = {};
  const store = { getItem: (k) => m[k] ?? null, setItem: (k, v) => { m[k] = v; } };
  const f = createFavorites(store);
  assert.equal(f.toggle('black metal'), true);
  assert.equal(createFavorites(store).has('black metal'), true);
  assert.equal(f.toggle('black metal'), false);
  assert.deepEqual(createFavorites(store).list(), []);
  assert.deepEqual(createFavorites({ getItem: () => '{x', setItem: () => { throw new Error(); } }).list(), []);
});
