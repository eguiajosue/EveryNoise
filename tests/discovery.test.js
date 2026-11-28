import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createDiscovery } from '../src/game/discovery.js';

const memory = (init = {}) => {
  const m = { ...init };
  return { getItem: (k) => m[k] ?? null, setItem: (k, v) => { m[k] = v; }, m };
};

test('progress is kept by name, marked once, and survives a reload', () => {
  const store = memory();
  const d = createDiscovery(['rock', 'pop', 'jazz'], store);
  assert.equal(d.mark(1), true);
  assert.equal(d.mark(1), false);
  assert.equal(d.count, 1);
  d.flush();
  // reload with the data re-ordered and a genre added
  const again = createDiscovery(['jazz', 'pop', 'metal', 'rock'], store);
  assert.equal(again.count, 1);
  assert.ok(again.has(1) && !again.has(0));
});

test('broken or blocked storage does not break the game', () => {
  const d = createDiscovery(['rock'], { getItem: () => '{not json', setItem: () => { throw new Error('quota'); } });
  assert.equal(d.count, 0);
  assert.equal(d.mark(0), true);
  d.flush();
  assert.equal(createDiscovery(['rock'], null).count, 0);
});

