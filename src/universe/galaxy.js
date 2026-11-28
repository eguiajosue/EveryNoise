import * as THREE from 'three';
import { shapePoint, kelvinToRGB, rng } from './layout.js';

// Soft round sprite for dust/gas, sized in world units (uScale = px per unit at distance 1).
function dustMaterial(blending, uniforms) {
  return new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    blending,
    vertexShader: /* glsl */ `
      attribute vec3 aColor; attribute float aSize; attribute float aAlpha;
      uniform float uScale;
      varying vec3 vColor; varying float vAlpha;
      void main() {
        vColor = aColor; vAlpha = aAlpha;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = min(256.0, aSize * uScale / -mv.z);
        // tiny far-away dust would alias into noise, and dust right at the camera would fog it: fade both
        vAlpha *= smoothstep(0.5, 3.0, gl_PointSize) * smoothstep(0.3, 3.0, -mv.z);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uDim;
      varying vec3 vColor; varying float vAlpha;
      void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0;
        float a = exp(-d * d * 4.0) * vAlpha * uDim;
        if (a < 0.003) discard;
        gl_FragColor = vec4(vColor, a);
      }`,
  });
}

let nebulaTex;
function nebulaTexture() {
  if (nebulaTex) return nebulaTex;
  // value-noise fbm on a canvas, once, shared by every nebula sprite
  const N = 128, c = document.createElement('canvas');
  c.width = c.height = N;
  const g = c.getContext('2d'), img = g.createImageData(N, N), r = rng(9);
  const grid = Array.from({ length: 17 * 17 }, r);
  const at = (x, y, f) => {
    const gx = x / N * f, gy = y / N * f, ix = Math.floor(gx), iy = Math.floor(gy), fx = gx - ix, fy = gy - iy;
    const v = (a, b) => grid[((iy + b) % f) * 17 + ((ix + a) % f)];
    const sm = (t) => t * t * (3 - 2 * t);
    return (v(0, 0) * (1 - sm(fx)) + v(1, 0) * sm(fx)) * (1 - sm(fy)) + (v(0, 1) * (1 - sm(fx)) + v(1, 1) * sm(fx)) * sm(fy);
  };
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const n = at(x, y, 4) * 0.5 + at(x, y, 8) * 0.3 + at(x, y, 16) * 0.2;
    const d = Math.hypot(x - N / 2, y - N / 2) / (N / 2);
    const a = Math.max(0, n - 0.35) * 1.8 * Math.max(0, 1 - d * d);
    img.data.set([255, 255, 255, Math.min(255, a * 255)], (y * N + x) * 4);
  }
  g.putImageData(img, 0, 0);
  nebulaTex = new THREE.CanvasTexture(c);
  return nebulaTex;
}

let coreTex;
function coreTexture() {
  if (coreTex) return coreTex;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d'), grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.15, 'rgba(255,240,210,0.6)');
  grad.addColorStop(0.5, 'rgba(255,200,150,0.12)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  coreTex = new THREE.CanvasTexture(c);
  return coreTex;
}

// Dust, dark lanes, H-II nebulae and the core glow of one galaxy. `quality` 0..1 scales particle counts.
export function createGalaxyVisuals(galaxy, familyColor, uniforms, quality = 1) {
  const group = new THREE.Group();
  const r = rng(galaxy.seed + 1);
  const R = galaxy.radius;
  const tint = new THREE.Color(familyColor);
  const warm = new THREE.Color(...kelvinToRGB(4200)), cool = new THREE.Color(...kelvinToRGB(11000)), hii = new THREE.Color(1, 0.42, 0.62);

  const points = (count, make, blending) => {
    const pos = new Float32Array(count * 3), col = new Float32Array(count * 3), size = new Float32Array(count), alpha = new Float32Array(count);
    const c = new THREE.Color();
    for (let k = 0; k < count; k++) make(k, pos, col, size, alpha, c);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
    geo.setAttribute('aAlpha', new THREE.BufferAttribute(alpha, 1));
    const p = new THREE.Points(geo, dustMaterial(blending, uniforms));
    p.frustumCulled = false;
    return p;
  };

  // glowing dust: warm towards the core, blue in the arms, a touch of the galaxy's own colour
  const n = Math.floor((2500 + R * R * 30) * quality);
  group.add(points(n, (k, pos, col, size, alpha, c) => {
    const p = shapePoint(galaxy.type, R, r);
    pos.set(p, k * 3);
    const t = Math.min(1, Math.hypot(...p) / R);
    c.copy(warm).lerp(cool, t).lerp(tint, 0.25);
    if (r() < 0.04 && t > 0.3) c.copy(hii);
    c.toArray(col, k * 3);
    size[k] = 0.25 + r() * 0.5 + (1 - t) * 0.5;
    alpha[k] = (0.012 + r() * 0.025) * Math.sqrt(3000 / n); // keep total brightness similar for big galaxies
  }, THREE.AdditiveBlending));

  // dark dust lanes on the inner edge of the arms (normal blending darkens what is behind)
  if (!['elliptical'].includes(galaxy.type)) {
    group.add(points(Math.floor(n * 0.2), (k, pos, col, size, alpha) => {
      pos.set(shapePoint(galaxy.type, R * 0.95, r, 1), k * 3);
      col.set([0.04, 0.025, 0.02], k * 3);
      size[k] = 0.6 + r() * 0.8;
      alpha[k] = 0.18;
    }, THREE.NormalBlending));
  }

  // emission nebulae
  const nebCount = Math.floor((6 + R) * quality);
  for (let k = 0; k < nebCount; k++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({
      map: nebulaTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      color: [hii, cool, tint, new THREE.Color(0.3, 0.9, 0.8)][Math.floor(r() * 4)], opacity: 0.22, rotation: r() * Math.PI * 2,
    }));
    s.position.fromArray(shapePoint(galaxy.type, R * 0.9, r));
    s.scale.setScalar(R * (0.15 + r() * 0.25));
    s.userData.baseOpacity = 0.22;
    group.add(s);
  }

  const core = new THREE.Sprite(new THREE.SpriteMaterial({ map: coreTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: warm }));
  core.scale.setScalar(R * (galaxy.type === 'elliptical' ? 0.8 : 0.5));
  core.material.opacity = core.userData.baseOpacity = 0.4;
  group.add(core);

  return {
    group,
    setDim(d) {
      group.children.forEach((o) => o.isSprite && (o.material.opacity = o.userData.baseOpacity * d));
    },
  };
}
