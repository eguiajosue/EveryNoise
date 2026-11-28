// Pure particle data for a galaxy's dust (no three.js), so it can run in a Web Worker.
import { shapePoint, kelvinToRGB, rng } from './layout.js';

const WARM = kelvinToRGB(4200), COOL = kelvinToRGB(11000), HII = [1, 0.42, 0.62];
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

export const dustCount = (galaxy, quality) => Math.max(200, Math.floor((2500 + galaxy.radius ** 2 * 30) * quality));

// quality: 1 = full detail; the seed also depends on it so low and high detail don't share the same points
export function dustBuffers(galaxy, tint, quality) {
  const R = galaxy.radius, r = rng(galaxy.seed + Math.round(quality * 1000));
  const n = dustCount(galaxy, quality);
  const glow = buffers(n);
  for (let k = 0; k < n; k++) {
    // glowing dust: warm towards the core, blue in the arms, a touch of the galaxy's own colour
    const p = shapePoint(galaxy.type, R, r);
    glow.pos.set(p, k * 3);
    const t = Math.min(1, Math.hypot(...p) / R);
    glow.col.set(r() < 0.04 && t > 0.3 ? HII : mix(mix(WARM, COOL, t), tint, 0.25), k * 3);
    glow.size[k] = 0.25 + r() * 0.5 + (1 - t) * 0.5;
    glow.alpha[k] = (0.012 + r() * 0.025) * Math.sqrt(3000 / n); // total brightness stays similar at any count
  }
  // dark dust lanes on the inner edge of the arms
  let dark = null;
  if (galaxy.type !== 'elliptical') {
    const m = Math.floor(n * 0.2);
    dark = buffers(m);
    for (let k = 0; k < m; k++) {
      dark.pos.set(shapePoint(galaxy.type, R * 0.95, r, 1), k * 3);
      dark.col.set([0.04, 0.025, 0.02], k * 3);
      dark.size[k] = 0.6 + r() * 0.8;
      dark.alpha[k] = 0.18 * Math.min(1, Math.sqrt(600 / m));
    }
  }
  return { glow, dark };
}

function buffers(n) {
  return { pos: new Float32Array(n * 3), col: new Float32Array(n * 3), size: new Float32Array(n), alpha: new Float32Array(n) };
}
