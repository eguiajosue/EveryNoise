import * as THREE from 'three';

// World box: x,z span ±SX/SZ, y spans ±SY (the original map is very tall, so keep it ~1:3).
const SX = 6.5, SY = 10, SZ = 5;
const K = 3;

export function createNetwork(data, scene) {
  const rows = data.rows;
  const count = rows.length;
  const genres = rows.map(([name, , , , color, pop, artist, track]) => ({ name, color, pop, artist, track }));

  const positions = new Float32Array(count * 3);
  const radii = new Float32Array(count);
  const colors = [];
  const hsl = {};
  rows.forEach(([, x, y, z, color, pop], i) => {
    positions[i * 3] = x * SX;
    positions[i * 3 + 1] = y * SY;
    positions[i * 3 + 2] = z * SZ;
    radii[i] = 0.025 + pop * 0.07;
    // The original palette is muted; push it towards neon.
    new THREE.Color(color).getHSL(hsl);
    colors.push(new THREE.Color().setHSL(hsl.h, Math.min(1, hsl.s * 1.2 + 0.35), 0.5));
  });

  // Nodes: one instanced mesh.
  const mesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 2), new THREE.MeshBasicMaterial({ color: 0xffffff }), count);
  const m4 = new THREE.Matrix4();
  const setNode = (i, scale, color) => {
    const r = radii[i] * scale;
    m4.makeScale(r, r, r).setPosition(positions[i * 3], positions[i * 3 + 1], positions[i * 3 + 2]);
    mesh.setMatrixAt(i, m4);
    mesh.setColorAt(i, color);
  };
  for (let i = 0; i < count; i++) setNode(i, 1, colors[i]);
  mesh.frustumCulled = false;
  scene.add(mesh);

  // Synapses: k nearest neighbours.
  const edges = knnEdges(positions, count, K);
  const neighbours = Array.from({ length: count }, () => []);
  for (let e = 0; e < edges.length; e += 2) {
    neighbours[edges[e]].push(edges[e + 1]);
    neighbours[edges[e + 1]].push(edges[e]);
  }
  const lines = createSynapses(positions, colors, edges);
  scene.add(lines);

  // Hover highlight: the hovered node's synapses drawn bright on top.
  const hiGeom = new THREE.BufferGeometry();
  hiGeom.setAttribute('position', new THREE.BufferAttribute(new Float32Array(64 * 6), 3));
  const hiLines = new THREE.LineSegments(hiGeom, new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }));
  hiLines.frustumCulled = false;
  hiLines.visible = false;
  scene.add(hiLines);

  const white = new THREE.Color(0xffffff);
  const hot = new THREE.Color();
  let hovered = -1;
  function setHover(i) {
    if (i === hovered) return;
    if (hovered >= 0) setNode(hovered, 1, colors[hovered]);
    hovered = i;
    if (i >= 0) {
      setNode(i, 1.8, hot.copy(colors[i]).lerp(white, 0.6));
      const p = hiGeom.attributes.position.array;
      const nb = neighbours[i].slice(0, 64);
      nb.forEach((j, k) => {
        p.set([positions[i * 3], positions[i * 3 + 1], positions[i * 3 + 2], positions[j * 3], positions[j * 3 + 1], positions[j * 3 + 2]], k * 6);
      });
      hiGeom.setDrawRange(0, nb.length * 2);
      hiGeom.attributes.position.needsUpdate = true;
      hiLines.material.color.copy(colors[i]).lerp(white, 0.4);
    }
    hiLines.visible = i >= 0;
    mesh.instanceMatrix.needsUpdate = true;
    mesh.instanceColor.needsUpdate = true;
  }

  // Screen projection of every node, shared by picking and labels.
  const screen = new Float32Array(count * 3); // x px, y px, depth (<=0 means behind camera)
  const vp = new THREE.Matrix4();
  function project(camera, w, h) {
    const m = vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).elements;
    for (let i = 0; i < count; i++) {
      const x = positions[i * 3], y = positions[i * 3 + 1], z = positions[i * 3 + 2];
      const cw = m[3] * x + m[7] * y + m[11] * z + m[15];
      if (cw < 0.02) { screen[i * 3 + 2] = 0; continue; }
      screen[i * 3] = ((m[0] * x + m[4] * y + m[8] * z + m[12]) / cw * 0.5 + 0.5) * w;
      screen[i * 3 + 1] = (-(m[1] * x + m[5] * y + m[9] * z + m[13]) / cw * 0.5 + 0.5) * h;
      screen[i * 3 + 2] = cw;
    }
  }

  return {
    count, genres, positions, radii, colors, neighbours, screen, mesh,
    setHover, project,
    position: (i, v = new THREE.Vector3()) => v.fromArray(positions, i * 3),
    update(t) { lines.material.uniforms.uTime.value = t; },
  };
}

// Spatial-hash kNN so 6k nodes don't need O(n²). Returns flat [a,b,a,b,...] deduped.
export function knnEdges(positions, count, k) {
  const cell = 1.1;
  const key = (x, y, z) => `${x},${y},${z}`;
  const grid = new Map();
  const cellOf = (i) => [0, 1, 2].map((d) => Math.floor(positions[i * 3 + d] / cell));
  for (let i = 0; i < count; i++) {
    const kk = key(...cellOf(i));
    if (!grid.has(kk)) grid.set(kk, []);
    grid.get(kk).push(i);
  }
  const seen = new Set();
  const out = [];
  for (let i = 0; i < count; i++) {
    const [cx, cy, cz] = cellOf(i);
    let cand = [];
    for (let r = 1; cand.length < k && r <= 6; r++) {
      cand = [];
      for (let dx = -r; dx <= r; dx++) for (let dy = -r; dy <= r; dy++) for (let dz = -r; dz <= r; dz++) {
        const list = grid.get(key(cx + dx, cy + dy, cz + dz));
        if (list) for (const j of list) if (j !== i) cand.push(j);
      }
    }
    const d2 = (j) => (positions[i * 3] - positions[j * 3]) ** 2 + (positions[i * 3 + 1] - positions[j * 3 + 1]) ** 2 + (positions[i * 3 + 2] - positions[j * 3 + 2]) ** 2;
    cand.sort((a, b) => d2(a) - d2(b));
    for (const j of cand.slice(0, k)) {
      const id = Math.min(i, j) * count + Math.max(i, j);
      if (!seen.has(id)) { seen.add(id); out.push(i, j); }
    }
  }
  return out;
}

function createSynapses(positions, colors, edges) {
  const n = edges.length; // vertices
  const pos = new Float32Array(n * 3), col = new Float32Array(n * 3), t = new Float32Array(n), seed = new Float32Array(n);
  for (let v = 0; v < n; v++) {
    const i = edges[v];
    pos.set(positions.subarray(i * 3, i * 3 + 3), v * 3);
    col.set([colors[i].r, colors[i].g, colors[i].b], v * 3);
    t[v] = v % 2;
    if (v % 2 === 0) seed[v] = seed[v + 1] = Math.random();
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
  g.setAttribute('aT', new THREE.BufferAttribute(t, 1));
  g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
  const material = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 } },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      attribute vec3 aColor; attribute float aT; attribute float aSeed;
      varying vec3 vColor; varying float vT; varying float vSeed; varying float vFog;
      void main() {
        vColor = aColor; vT = aT; vSeed = aSeed;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vFog = exp(-0.045 * length(mv.xyz));
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      varying vec3 vColor; varying float vT; varying float vSeed; varying float vFog;
      void main() {
        float p = fract(uTime * (0.12 + 0.25 * vSeed) + vSeed * 7.0);
        if (vSeed > 0.5) p = 1.0 - p; // pulses travel both ways
        float g = smoothstep(0.14, 0.0, abs(vT - p));
        gl_FragColor = vec4(vColor * (0.5 + g * 2.5), (0.07 + g * 0.6) * vFog);
      }`,
  });
  const lines = new THREE.LineSegments(g, material);
  lines.frustumCulled = false;
  return lines;
}
