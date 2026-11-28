import { test } from 'node:test';
import assert from 'node:assert/strict';
import { computeLayout, kelvinToRGB, shapePoint, SHAPES, KIND, rng } from '../src/universe/layout.js';

// metal (hub) > black metal (sun) > depressive black metal (planet) > some moon; plus a lone star
const genres = [
  { name: 'metal', pop: 1, parent: -1 },
  { name: 'black metal', pop: 0.5, parent: 0 },
  { name: 'depressive black metal', pop: 0.2, parent: 1 },
  { name: 'moon genre', pop: 0.1, parent: 2 },
  { name: 'thrash', pop: 0.4, parent: 0 },
  { name: 'pop', pop: 1, parent: -1 },
];
const families = [{ hub: 0 }, { hub: 5 }];

test('kinds follow the hierarchy: core > sun > planet, leaves are stars', () => {
  const L = computeLayout(genres, families);
  assert.deepEqual([...L.kind], [KIND.CORE, KIND.SUN, KIND.PLANET, KIND.PLANET, KIND.STAR, KIND.CORE]);
  assert.deepEqual(L.orbits, [2, 1]); // only planets of a sun get a ring
});

test('layout is deterministic, finite, cores at the galaxy origin, planets close to their sun', () => {
  const a = computeLayout(genres, families), b = computeLayout(genres, families);
  assert.deepEqual([...a.local], [...b.local]);
  assert.ok([...a.local].every(Number.isFinite));
  assert.deepEqual([...a.local.slice(0, 3)], [0, 0, 0]);
  const d = (i, j) => Math.hypot(a.local[i * 3] - a.local[j * 3], a.local[i * 3 + 1] - a.local[j * 3 + 1], a.local[i * 3 + 2] - a.local[j * 3 + 2]);
  assert.ok(d(2, 1) < 1, `planet orbit ${d(2, 1)}`);
  assert.ok(d(3, 2) < 0.3, `moon orbit ${d(3, 2)}`);
  assert.ok(d(1, 0) > 0.7, 'stars keep clear of the core');
});

test('black-body colours: hot is blue, cool is red', () => {
  const [r1, , b1] = kelvinToRGB(25000), [r2, g2, b2] = kelvinToRGB(3000);
  assert.ok(b1 > r1 && r2 > g2 && g2 > b2);
});

test('every galaxy shape stays within ~1.8 radii', () => {
  const r = rng(1);
  for (const s of SHAPES) for (let k = 0; k < 2000; k++) assert.ok(Math.hypot(...shapePoint(s, 10, r)) < 18, s);
});
