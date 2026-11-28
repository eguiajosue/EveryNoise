// Pure layout of the genre universe: galaxy (family) > system (subgenre with children) > planets/moons.
// No three.js / DOM here so it can be unit-tested in node.

export const SHAPES = ['spiral2', 'barred', 'spiral4', 'elliptical', 'ring', 'irregular'];
export const KIND = { STAR: 0, SUN: 1, PLANET: 2, CORE: 3 };
const UNIVERSE_R = 60;

export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// clamped to ±3σ so no star flies off into another galaxy
export const gauss = (r) => Math.max(-3, Math.min(3, Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r())));

// A point of a galaxy of radius R in its local frame (disc on XZ). `lane` shifts points to the inner edge
// of the arms, where the dark dust lanes are.
export function shapePoint(type, R, r, lane = 0) {
  const disc = (rad, theta, thick = 0.04) => [Math.cos(theta) * rad, gauss(r) * R * thick * (1.1 - rad / R), Math.sin(theta) * rad];
  const spiral = (arms, start = 0) => {
    const rad = Math.min(R, start + (R - start) * Math.min(1, -Math.log(1 - r() * 0.97) / 3.2));
    const arm = Math.floor(r() * arms);
    const theta = (arm * 2 * Math.PI) / arms + Math.log(1 + rad) * 2.4 - lane * 0.25 + gauss(r) * (0.28 + 0.1 * (1 - rad / R));
    return disc(rad, theta);
  };
  switch (type) {
    case 'spiral2': return spiral(2);
    case 'spiral4': return spiral(4);
    case 'barred': {
      if (r() < 0.25) return [(r() * 2 - 1) * R * 0.32, gauss(r) * R * 0.03, gauss(r) * R * 0.05];
      return spiral(2, R * 0.3);
    }
    case 'elliptical': return [gauss(r) * R * 0.38, gauss(r) * R * 0.26, gauss(r) * R * 0.32];
    case 'ring': {
      if (r() < 0.15) return [gauss(r) * R * 0.08, gauss(r) * R * 0.05, gauss(r) * R * 0.08];
      return disc(R * (0.72 + gauss(r) * 0.07), r() * 2 * Math.PI, 0.03);
    }
    default: { // irregular: a few lumpy clumps
      const k = Math.floor(r() * 4);
      const c = [[0.3, 0, 0.1], [-0.35, 0.05, 0.25], [0.05, -0.05, -0.4], [-0.1, 0, -0.05]][k];
      return [(c[0] + gauss(r) * 0.2) * R, (c[1] + gauss(r) * 0.08) * R, (c[2] + gauss(r) * 0.2) * R];
    }
  }
}

// Approximate black-body colour (Tanner Helland), 0..1 RGB.
export function kelvinToRGB(k) {
  const t = k / 100;
  const c = (v) => Math.max(0, Math.min(255, v)) / 255;
  const r = t <= 66 ? 255 : 329.698727446 * (t - 60) ** -0.1332047592;
  const g = t <= 66 ? 99.4708025861 * Math.log(t) - 161.1195681661 : 288.1221695283 * (t - 60) ** -0.0755148492;
  const b = t >= 66 ? 255 : t <= 19 ? 0 : 138.5177312231 * Math.log(t - 10) - 305.0447927307;
  return [c(r), c(g), c(b)];
}

// Spectral classes (temperature range K, share, radius factor), skewed towards bright classes so the sky has colour.
const CLASSES = [
  [[18000, 30000], 0.06, 2.0], // O/B blue
  [[7500, 10000], 0.14, 1.4], // A white-blue
  [[6000, 7500], 0.18, 1.15], // F white
  [[5200, 6000], 0.22, 1.0], // G yellow
  [[3900, 5200], 0.22, 0.85], // K orange
  [[2600, 3900], 0.18, 0.7], // M red
];
const PLANET_COLORS = [[0.72, 0.55, 0.38], [0.33, 0.55, 0.85], [0.85, 0.62, 0.35], [0.55, 0.85, 0.9], [0.6, 0.45, 0.7], [0.8, 0.35, 0.25], [0.9, 0.85, 0.65]];

export function computeLayout(genres, families) {
  const n = genres.length;
  const r = rng(20261128);
  const children = Array.from({ length: n }, () => []);
  genres.forEach((g, i) => g.parent >= 0 && children[g.parent].push(i));

  const local = new Float32Array(n * 3);
  const size = new Float32Array(n);
  const color = new Float32Array(n * 3);
  const kind = new Uint8Array(n);
  const orbits = []; // [child, parent] pairs that draw an orbit ring

  const galaxies = families.map((f, gi) => {
    const hub = f.hub;
    const members = children[hub].length;
    const R = 4 + 0.42 * Math.sqrt(members);
    // galaxy centres on a jittered sphere, each tilted differently
    const y = 1 - (2 * (gi + 0.5)) / families.length;
    const a = gi * Math.PI * (3 - Math.sqrt(5));
    const d = UNIVERSE_R * (0.75 + 0.5 * r());
    const center = [Math.cos(a) * Math.sqrt(1 - y * y) * d, y * d * 0.6, Math.sin(a) * Math.sqrt(1 - y * y) * d];
    return { family: gi, hub, type: SHAPES[gi % SHAPES.length], radius: R, center, tilt: [(r() - 0.5) * 1.6, r() * Math.PI * 2, (r() - 0.5) * 1.6], seed: Math.floor(r() * 1e9) };
  });

  const setColor = (i, rgb) => color.set(rgb, i * 3);

  // place a node's children on orbits around it (planets around suns, moons around planets)
  function orbit(p, level) {
    const kids = children[p];
    let rad = size[p] * (level === 1 ? 3 : 2.5) + (level === 1 ? 0.12 : 0.04);
    for (const c of kids) {
      kind[c] = KIND.PLANET;
      size[c] = (level === 1 ? 0.028 : 0.016) + genres[c].pop * 0.02;
      setColor(c, PLANET_COLORS[Math.floor(r() * PLANET_COLORS.length)]);
      rad += size[c] * 2 + (level === 1 ? 0.07 : 0.03);
      const th = r() * Math.PI * 2;
      local.set([local[p * 3] + Math.cos(th) * rad, local[p * 3 + 1] + gauss(r) * 0.01, local[p * 3 + 2] + Math.sin(th) * rad], c * 3);
      if (level === 1) orbits.push(c, p);
      orbit(c, level + 1);
    }
  }

  for (const g of galaxies) {
    const R = g.radius, hub = g.hub;
    const gr = rng(g.seed);
    kind[hub] = KIND.CORE;
    size[hub] = 0.3;
    setColor(hub, kelvinToRGB(4800));
    for (const i of children[hub]) {
      const p = shapePoint(g.type, R, gr);
      if (Math.hypot(...p) < 0.8) p[0] += 0.8; // keep the core clear
      local.set(p, i * 3);
      let u = r() - genres[i].pop * 0.25; // popular genres skew to hot, big stars
      const cls = CLASSES.find(([, share]) => (u -= share) < 0) ?? CLASSES[5];
      const [lo, hi] = cls[0];
      const giant = r() < 0.04 ? 2.2 : 1; // the odd red/blue giant
      setColor(i, kelvinToRGB(lo + r() * (hi - lo)));
      if (children[i].length) {
        kind[i] = KIND.SUN;
        size[i] = (0.08 + genres[i].pop * 0.05) * cls[2];
        orbit(i, 1);
      } else {
        kind[i] = KIND.STAR;
        size[i] = (0.03 + genres[i].pop * 0.05) * cls[2] * giant;
      }
    }
  }

  return { local, size, color, kind, orbits, children, galaxies };
}
