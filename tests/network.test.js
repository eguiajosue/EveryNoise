import { test } from 'node:test';
import assert from 'node:assert/strict';
import { knnEdges } from '../src/network.js';

test('knnEdges links nearest neighbours once, even across empty cells', () => {
  // points on the x axis at 0, 0.1, 5, 5.2 -> two far-apart pairs
  const p = new Float32Array([0, 0, 0, 0.1, 0, 0, 5, 0, 0, 5.2, 0, 0]);
  const e = knnEdges(p, 4, 1);
  const pairs = [];
  for (let i = 0; i < e.length; i += 2) pairs.push([Math.min(e[i], e[i + 1]), Math.max(e[i], e[i + 1])].join('-'));
  assert.deepEqual(pairs.sort(), ['0-1', '2-3']);
});

test('knnEdges finds neighbours several cells away', () => {
  const p = new Float32Array([0, 0, 0, 4, 0, 0]);
  assert.equal(knnEdges(p, 2, 1).length, 2);
});
