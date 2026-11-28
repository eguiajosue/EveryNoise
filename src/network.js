import * as THREE from 'three';

const DIM = 0.12; // brightness of sectors filtered out

export function createNetwork(data, scene) {
  const { rows, links, families } = data;
  const count = rows.length;
  const genres = rows.map(([name, , , , color, pop, artist, track, family, parent]) => ({ name, color, pop, artist, track, family, parent }));
  const hubs = new Set(families.map((f) => f.hub));

  const positions = new Float32Array(count * 3);
  const radii = new Float32Array(count);
  const colors = [];
  const famColors = families.map((f) => new THREE.Color(f.color));
  rows.forEach(([, x, y, z, color, pop, , , family], i) => {
    positions.set([x, y, z], i * 3);
    radii[i] = hubs.has(i) ? 0.38 : 0.045 + pop * 0.07;
    // Sector colour, nudged by the genre's own colour from Every Noise so neighbours differ a little.
    colors.push(famColors[family].clone().lerp(new THREE.Color(color), 0.25).multiplyScalar(0.85));
  });

  // Orbs: lit spheres, so they read as orbs without blowing out the bloom.
  scene.add(new THREE.AmbientLight(0xffffff, 0.9));
  const sun = new THREE.DirectionalLight(0xffffff, 1.6);
  sun.position.set(0.4, 1, 0.8);
  scene.add(sun, sun.target);
  const mesh = new THREE.InstancedMesh(
    new THREE.IcosahedronGeometry(1, 3),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.35, metalness: 0.1 }),
    count,
  );
  const m4 = new THREE.Matrix4();
  const tmpC = new THREE.Color();
  const white = new THREE.Color(0xffffff);
  let filterFamily = -1, hovered = -1, selected = -1;
  const brightness = (i) => (filterFamily < 0 || genres[i].family === filterFamily ? 1 : DIM);
  function paint(i) {
    const s = i === hovered ? 1.7 : i === selected ? 1.35 : 1;
    const r = radii[i] * s;
    m4.makeScale(r, r, r).setPosition(positions[i * 3], positions[i * 3 + 1], positions[i * 3 + 2]);
    mesh.setMatrixAt(i, m4);
    tmpC.copy(colors[i]).multiplyScalar(brightness(i));
    if (i === hovered || i === selected) tmpC.lerp(white, 0.35);
    mesh.setColorAt(i, tmpC);
  }
  for (let i = 0; i < count; i++) paint(i);
  mesh.frustumCulled = false;
  scene.add(mesh);

  const neighbours = Array.from({ length: count }, () => []);
  for (let e = 0; e < links.length; e += 2) {
    neighbours[links[e]].push(links[e + 1]);
    neighbours[links[e + 1]].push(links[e]);
  }
  const lines = createSynapses(positions, colors, links, genres);
  scene.add(lines);

  // Hovered node's synapses, drawn bright.
  const MAXH = 256;
  const hiGeom = new THREE.BufferGeometry();
  hiGeom.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MAXH * 6), 3));
  const hiLines = new THREE.LineSegments(hiGeom, new THREE.LineBasicMaterial({ transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false }));
  hiLines.frustumCulled = false;
  hiLines.visible = false;
  scene.add(hiLines);

  // Soft glow around the selected orb ("resplandece un poco").
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  glow.visible = false;
  scene.add(glow);

  const refresh = () => {
    mesh.instanceMatrix.needsUpdate = true;
    mesh.instanceColor.needsUpdate = true;
  };

  function setHover(i) {
    if (i === hovered) return;
    const prev = hovered;
    hovered = i;
    if (prev >= 0) paint(prev);
    if (i >= 0) {
      paint(i);
      const p = hiGeom.attributes.position.array;
      const nb = neighbours[i].slice(0, MAXH);
      nb.forEach((j, k) => {
        p.set(positions.subarray(i * 3, i * 3 + 3), k * 6);
        p.set(positions.subarray(j * 3, j * 3 + 3), k * 6 + 3);
      });
      hiGeom.setDrawRange(0, nb.length * 2);
      hiGeom.attributes.position.needsUpdate = true;
      hiLines.material.color.copy(colors[i]).lerp(white, 0.3);
    }
    hiLines.visible = i >= 0;
    refresh();
  }

  function setSelected(i) {
    const prev = selected;
    selected = i;
    if (prev >= 0) paint(prev);
    if (i >= 0) {
      paint(i);
      glow.position.fromArray(positions, i * 3);
      glow.material.color.copy(colors[i]).lerp(white, 0.4);
    }
    glow.visible = i >= 0;
    refresh();
  }

  function setFilter(f) {
    if (f === filterFamily) return;
    filterFamily = f;
    for (let i = 0; i < count; i++) paint(i);
    refresh();
    lines.material.uniforms.uFamily.value = f;
  }

  // Screen projection of every node, shared by picking and labels.
  const screen = new Float32Array(count * 3); // x px, y px, depth (0 = behind camera)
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
    count, genres, families, hubs, positions, radii, colors, neighbours, screen, mesh,
    setHover, setSelected, setFilter, project,
    get filter() { return filterFamily; },
    get selected() { return selected; },
    position: (i, v = new THREE.Vector3()) => v.fromArray(positions, i * 3),
    update(t) {
      lines.material.uniforms.uTime.value = t;
      if (glow.visible) glow.scale.setScalar(radii[selected] * (7 + Math.sin(t * 3) * 1.5));
    },
  };
}

function createSynapses(positions, colors, links, genres) {
  const n = links.length; // vertices
  const pos = new Float32Array(n * 3), col = new Float32Array(n * 3), t = new Float32Array(n), seed = new Float32Array(n), fam = new Float32Array(n);
  for (let v = 0; v < n; v += 2) {
    const a = links[v], b = links[v + 1];
    // Links between sector hubs belong to no sector (-1) so they stay faint when filtering.
    const f = genres[a].family === genres[b].family ? genres[a].family : -1;
    const s = Math.random();
    for (const [k, i] of [[v, a], [v + 1, b]]) {
      pos.set(positions.subarray(i * 3, i * 3 + 3), k * 3);
      col.set([colors[i].r, colors[i].g, colors[i].b], k * 3);
      t[k] = k - v;
      seed[k] = s;
      fam[k] = f;
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
  g.setAttribute('aT', new THREE.BufferAttribute(t, 1));
  g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
  g.setAttribute('aFamily', new THREE.BufferAttribute(fam, 1));
  const material = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uFamily: { value: -1 } },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      attribute vec3 aColor; attribute float aT; attribute float aSeed; attribute float aFamily;
      uniform float uFamily;
      varying vec3 vColor; varying float vT; varying float vSeed; varying float vFade;
      void main() {
        vColor = aColor; vT = aT; vSeed = aSeed;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        float keep = (uFamily < -0.5 || abs(aFamily - uFamily) < 0.5) ? 1.0 : 0.08;
        vFade = exp(-0.03 * length(mv.xyz)) * keep;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      varying vec3 vColor; varying float vT; varying float vSeed; varying float vFade;
      void main() {
        float p = fract(uTime * (0.12 + 0.25 * vSeed) + vSeed * 7.0);
        if (vSeed > 0.5) p = 1.0 - p; // pulses travel both ways
        float g = smoothstep(0.12, 0.0, abs(vT - p));
        gl_FragColor = vec4(vColor * (0.6 + g * 1.6), (0.14 + g * 0.5) * vFade);
      }`,
  });
  const lines = new THREE.LineSegments(g, material);
  lines.frustumCulled = false;
  return lines;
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
