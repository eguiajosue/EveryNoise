import * as THREE from 'three';
import { computeLayout, KIND } from './universe/layout.js';
import { createGalaxyVisuals } from './universe/galaxy.js';

const DIM = 0.1; // brightness of galaxies filtered out
const SPIN = 0.012; // galaxy rotation, rad/s

export function createNetwork(data, scene, { quality = 1 } = {}) {
  const { rows, families } = data;
  const count = rows.length;
  const genres = rows.map(([name, color, pop, artist, track, family, parent]) => ({ name, color, pop, artist, track, family, parent }));
  const hubs = new Set(families.map((f) => f.hub));
  const L = computeLayout(genres, families);
  const { local, size: radii, kind, children } = L;
  const colors = Array.from({ length: count }, (_, i) => new THREE.Color().fromArray(L.color, i * 3));

  // One group per galaxy: tilt (fixed) > spin (rotates) > stars, orbits, dust.
  const dustUniforms = { uScale: { value: 500 }, uDim: { value: 1 } };
  const starUniforms = { uScale: dustUniforms.uScale, uTime: { value: 0 } };
  const members = families.map(() => []);
  genres.forEach((g, i) => members[g.family].push(i));
  const slot = new Int32Array(count); // index inside its galaxy's buffers
  const galaxies = L.galaxies.map((G, gi) => {
    const tilt = new THREE.Group();
    tilt.position.fromArray(G.center);
    tilt.rotation.set(...G.tilt);
    const spin = new THREE.Group();
    tilt.add(spin);
    scene.add(tilt);

    const ids = members[gi];
    const pos = new Float32Array(ids.length * 3), col = new Float32Array(ids.length * 3), sz = new Float32Array(ids.length), kd = new Float32Array(ids.length);
    ids.forEach((i, k) => {
      slot[i] = k;
      pos.set(local.subarray(i * 3, i * 3 + 3), k * 3);
      kd[k] = kind[i];
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(sz, 1));
    geo.setAttribute('aKind', new THREE.BufferAttribute(kd, 1));
    const stars = new THREE.Points(geo, starMaterial(starUniforms));
    stars.frustumCulled = false;

    const dimUniform = { uScale: dustUniforms.uScale, uDim: { value: 1 } };
    const visuals = createGalaxyVisuals(G, families[gi].color, dimUniform, quality);
    const rings = orbitRings(L, ids);
    spin.add(visuals.group, rings, stars);
    return { ...G, tilt, spin, ids, geo, visuals, dimUniform, rings, lod: 'low' };
  });

  // Level of detail: full dust only for galaxies near the camera, generated in a Web Worker.
  let worker = null;
  try {
    worker = new Worker(new URL('./universe/dust.worker.js', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data }) => {
      const G = galaxies[data.id];
      if (G.lod === 'pending') { G.visuals.setDetail(data); G.lod = 'high'; }
    };
  } catch { /* no workers: galaxies keep their light dust */ }
  let lodTimer = 0;
  function updateLod(viewer) {
    galaxies.forEach((G, gi) => {
      const d = viewer.distanceTo(G.tilt.position);
      if (worker && G.lod === 'low' && d < G.radius * 3 + 25) {
        G.lod = 'pending';
        worker.postMessage({ id: gi, galaxy: { type: G.type, radius: G.radius, seed: G.seed }, tint: G.visuals.tint, quality });
      } else if (G.lod === 'high' && d > G.radius * 5 + 45) {
        G.visuals.dropDetail();
        G.lod = 'low';
      }
    });
  }

  const tmpC = new THREE.Color();
  const white = new THREE.Color(0xffffff);
  let filterFamily = -1, hovered = -1, selected = -1, focused = -1;
  const known = new Uint8Array(count).fill(1); // undiscovered stars are drawn dim and grey
  const brightness = (i) => (filterFamily < 0 || genres[i].family === filterFamily ? 1 : DIM);
  function paint(i) {
    const G = galaxies[genres[i].family], k = slot[i];
    const boost = i === hovered ? 1.8 : i === selected ? 1.4 : 1;
    // stars are drawn with a halo (sprite ~8x radius); planets are solid discs (~2.4x)
    G.geo.attributes.aSize.array[k] = i === focused ? 0 : radii[i] * (kind[i] === KIND.PLANET ? 2.4 : 8) * boost;
    tmpC.copy(colors[i]).multiplyScalar(brightness(i));
    if (!known[i]) { tmpC.setScalar(0.22 * brightness(i)); G.geo.attributes.aSize.array[k] *= 0.6; }
    if (i === hovered || i === selected) tmpC.lerp(white, 0.3);
    tmpC.toArray(G.geo.attributes.aColor.array, k * 3);
    G.dirty = true;
  }
  for (let i = 0; i < count; i++) paint(i);

  // Hover: lines to the genre's parent and subgenres ("connected by genre").
  const MAXH = 256;
  const hiGeom = new THREE.BufferGeometry();
  hiGeom.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MAXH * 6), 3));
  const hiLines = new THREE.LineSegments(hiGeom, new THREE.LineBasicMaterial({ transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }));
  hiLines.frustumCulled = false;
  hiLines.visible = false;
  scene.add(hiLines);

  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  glow.visible = false;
  scene.add(glow);

  const tv = new THREE.Vector3(), tw = new THREE.Vector3();
  const position = (i, v = new THREE.Vector3()) => v.fromArray(local, i * 3).applyMatrix4(galaxies[genres[i].family].spin.matrixWorld);
  const related = (i) => [...(genres[i].parent >= 0 ? [genres[i].parent] : []), ...children[i]].slice(0, MAXH);

  function drawHover() {
    if (hovered < 0) return;
    const p = hiGeom.attributes.position.array;
    const nb = related(hovered);
    position(hovered, tv);
    nb.forEach((j, k) => {
      tv.toArray(p, k * 6);
      position(j, tw).toArray(p, k * 6 + 3);
    });
    hiGeom.setDrawRange(0, nb.length * 2);
    hiGeom.attributes.position.needsUpdate = true;
  }

  function setHover(i) {
    if (i === hovered) return;
    const prev = hovered;
    hovered = i;
    if (prev >= 0) paint(prev);
    if (i >= 0) {
      paint(i);
      hiLines.material.color.copy(colors[i]).lerp(white, 0.4);
    }
    hiLines.visible = i >= 0;
  }

  function setSelected(i) {
    const prev = selected;
    selected = i;
    if (prev >= 0) paint(prev);
    if (i >= 0) {
      paint(i);
      glow.material.color.copy(colors[i]).lerp(white, 0.4);
    }
    glow.visible = i >= 0;
  }

  function setFocused(i) {
    const prev = focused;
    focused = i;
    if (prev >= 0) paint(prev);
    if (i >= 0) paint(i);
  }

  function setFilter(f) {
    if (f === filterFamily) return;
    filterFamily = f;
    for (let i = 0; i < count; i++) paint(i);
    galaxies.forEach((G, gi) => {
      const d = f < 0 || f === gi ? 1 : DIM;
      G.dimUniform.uDim.value = d;
      G.visuals.setDim(d);
      G.rings.visible = d === 1;
    });
  }

  // Planets of the star you orbit go round it (rigidly with their moons).
  const axis = new THREE.Vector3(0, 1, 0), q = new THREE.Quaternion();
  function spinSubtree(root, c, angle) {
    q.setFromAxisAngle(axis, angle);
    const cx = local[root * 3], cy = local[root * 3 + 1], cz = local[root * 3 + 2];
    const G = galaxies[genres[root].family], pos = G.geo.attributes.position.array;
    const stack = [c];
    while (stack.length) {
      const j = stack.pop();
      tv.set(local[j * 3] - cx, local[j * 3 + 1] - cy, local[j * 3 + 2] - cz).applyQuaternion(q);
      local[j * 3] = cx + tv.x; local[j * 3 + 1] = cy + tv.y; local[j * 3 + 2] = cz + tv.z;
      pos.set(local.subarray(j * 3, j * 3 + 3), slot[j] * 3);
      stack.push(...children[j]);
    }
    G.moved = true;
  }

  // Screen projection of every node, shared by picking and labels.
  const screen = new Float32Array(count * 3); // x px, y px, depth (0 = behind camera)
  const vp = new THREE.Matrix4(), mvp = new THREE.Matrix4();
  function project(camera, w, h) {
    vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    for (const G of galaxies) {
      const m = mvp.multiplyMatrices(vp, G.spin.matrixWorld).elements;
      for (const i of G.ids) {
        const x = local[i * 3], y = local[i * 3 + 1], z = local[i * 3 + 2];
        const cw = m[3] * x + m[7] * y + m[11] * z + m[15];
        if (cw < 0.02) { screen[i * 3 + 2] = 0; continue; }
        screen[i * 3] = ((m[0] * x + m[4] * y + m[8] * z + m[12]) / cw * 0.5 + 0.5) * w;
        screen[i * 3 + 1] = (-(m[1] * x + m[5] * y + m[9] * z + m[13]) / cw * 0.5 + 0.5) * h;
        screen[i * 3 + 2] = cw;
      }
    }
  }

  // How far the camera sits when it frames / orbits a node.
  const extent = (i) => children[i].reduce((m, c) => Math.max(m, Math.hypot(local[c * 3] - local[i * 3], local[c * 3 + 2] - local[i * 3 + 2])), 0);
  const frameDistance = (i) => (kind[i] === KIND.CORE ? galaxies[genres[i].family].radius * 2.4 : Math.max(3, extent(i) * 2.6));
  const focusDistance = (i) => (kind[i] === KIND.CORE ? 4 : Math.max(1.5, radii[i] * 7, Math.min(6, extent(i) * 1.6)));

  let spinSpeed = 1;
  return {
    count, genres, families, hubs, radii, colors, screen, kind, galaxies,
    setHover, setSelected, setFocused, setFilter, project, position, frameDistance, focusDistance,
    setKnown(i, v) { known[i] = v ? 1 : 0; paint(i); },
    get filter() { return filterFamily; },
    get selected() { return selected; },
    update(t, dt, camera, heightPx, { paused }) {
      dustUniforms.uScale.value = heightPx / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2));
      starUniforms.uTime.value = t;
      if ((lodTimer += dt) > 0.5) { lodTimer = 0; updateLod(camera.position); }
      // galaxies turn slowly, and stand still while you aim at or orbit something
      spinSpeed += ((paused ? 0 : 1) - spinSpeed) * Math.min(1, dt * 2);
      for (const G of galaxies) G.spin.rotation.y += dt * SPIN * spinSpeed;
      if (focused >= 0) {
        for (const c of children[focused]) {
          const r = Math.hypot(local[c * 3] - local[focused * 3], local[c * 3 + 2] - local[focused * 3 + 2]);
          spinSubtree(focused, c, (dt * 0.5) / Math.sqrt(Math.max(0.1, r))); // inner planets faster
        }
      }
      for (const G of galaxies) {
        G.tilt.updateMatrixWorld();
        if (G.dirty) { G.geo.attributes.aSize.needsUpdate = true; G.geo.attributes.aColor.needsUpdate = true; G.dirty = false; }
        if (G.moved) { G.geo.attributes.position.needsUpdate = true; G.moved = false; }
      }
      drawHover();
      glow.visible = selected >= 0 && selected !== focused; // in orbit the disc replaces the glow
      if (glow.visible) {
        position(selected, glow.position);
        glow.scale.setScalar(Math.max(0.4, radii[selected] * 9) * (1 + Math.sin(t * 3) * 0.15));
      }
    },
  };
}

// Faint orbit rings for planets of each sun, fading in only when the camera is close.
function orbitRings(L, ids) {
  const own = new Set(ids), SEG = 40, verts = [];
  for (let k = 0; k < L.orbits.length; k += 2) {
    const c = L.orbits[k], p = L.orbits[k + 1];
    if (!own.has(c)) continue;
    const [px, py, pz] = L.local.subarray(p * 3, p * 3 + 3);
    const rad = Math.hypot(L.local[c * 3] - px, L.local[c * 3 + 2] - pz);
    for (let s = 0; s < SEG; s++) {
      const a = (s / SEG) * Math.PI * 2, b = ((s + 1) / SEG) * Math.PI * 2;
      verts.push(px + Math.cos(a) * rad, py, pz + Math.sin(a) * rad, px + Math.cos(b) * rad, py, pz + Math.sin(b) * rad);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  const lines = new THREE.LineSegments(g, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      varying float vFade;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vFade = smoothstep(14.0, 3.0, -mv.z);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      varying float vFade;
      void main() { if (vFade < 0.01) discard; gl_FragColor = vec4(0.45, 0.65, 0.9, 0.22 * vFade); }`,
  }));
  lines.frustumCulled = false;
  return lines;
}

function starMaterial(uniforms) {
  return new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      attribute vec3 aColor; attribute float aSize; attribute float aKind;
      uniform float uTime; uniform float uScale;
      varying vec3 vColor; varying float vTwinkle; varying float vKind;
      void main() {
        vColor = aColor; vKind = aKind;
        vTwinkle = aKind > 1.5 && aKind < 2.5 ? 1.0 : 0.85 + 0.15 * sin(uTime * 1.7 + position.x * 13.0 + position.y * 7.0);
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = aSize > 0.0 ? clamp(aSize * uScale / -mv.z, 1.5, 512.0) : 0.0;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vColor; varying float vTwinkle; varying float vKind;
      void main() {
        vec2 uv = gl_PointCoord - 0.5;
        float d = length(uv) * 2.0;
        if (vKind > 1.5 && vKind < 2.5) {
          // planet: lit disc with limb darkening and a thin atmosphere
          if (d > 1.0) discard;
          float light = clamp(0.25 + dot(normalize(vec3(uv * 2.0, sqrt(max(0.0, 1.0 - d * d)))), normalize(vec3(-0.6, 0.5, 0.6))), 0.08, 1.0);
          float rim = smoothstep(0.75, 1.0, d) * 0.5;
          gl_FragColor = vec4(vColor * light + vec3(0.4, 0.6, 1.0) * rim * light, 1.0);
          return;
        }
        // star: hot white core, coloured halo, faint diffraction spikes on suns and cores
        float core = smoothstep(0.24, 0.0, d);
        float halo = exp(-d * d * 7.0) * 0.45;
        float spikes = (max(0.0, 1.0 - abs(uv.x) * 60.0) + max(0.0, 1.0 - abs(uv.y) * 60.0)) * (1.0 - d) * 0.35 * step(0.5, vKind);
        float a = (core + halo + spikes) * vTwinkle;
        if (a < 0.01) discard;
        vec3 white = vec3(min(1.0, 1.4 * max(vColor.r, max(vColor.g, vColor.b))));
        gl_FragColor = vec4(mix(vColor, white, core * 0.5), a);
      }`,
  });
}

function glowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, 'rgba(255,255,255,0.9)');
  r.addColorStop(0.2, 'rgba(255,255,255,0.35)');
  r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}
