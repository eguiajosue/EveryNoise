import * as THREE from 'three';
import { shapePoint, kelvinToRGB, rng } from './layout.js';
import { dustBuffers } from './dust.js';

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

// Dust, dark lanes, H-II nebulae and the core glow of one galaxy. Starts with light dust; setDetail()
// swaps in full-detail buffers (built in a Web Worker), dropDetail() goes back to save memory.
export function createGalaxyVisuals(galaxy, familyColor, uniforms, quality = 1) {
  const group = new THREE.Group();
  const r = rng(galaxy.seed + 1);
  const R = galaxy.radius;
  const tint = new THREE.Color(familyColor);
  const warm = new THREE.Color(...kelvinToRGB(4200)), cool = new THREE.Color(...kelvinToRGB(11000)), hii = new THREE.Color(1, 0.42, 0.62);

  const points = (b, blending) => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(b.pos, 3));
    geo.setAttribute('aColor', new THREE.BufferAttribute(b.col, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(b.size, 1));
    geo.setAttribute('aAlpha', new THREE.BufferAttribute(b.alpha, 1));
    const p = new THREE.Points(geo, dustMaterial(blending, uniforms));
    p.frustumCulled = false;
    return p;
  };
  let dust = [];
  const setDust = ({ glow, dark }) => {
    dust.forEach((p) => { group.remove(p); p.geometry.dispose(); p.material.dispose(); });
    dust = [points(glow, THREE.AdditiveBlending), ...(dark ? [points(dark, THREE.NormalBlending)] : [])];
    group.add(...dust);
  };
  const LOW = 0.12 * quality;
  setDust(dustBuffers(galaxy, tint.toArray(), LOW));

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
  core.material.opacity = core.userData.baseOpacity = 0.25;
  group.add(core);

  return {
    group,
    tint: tint.toArray(),
    setDetail: setDust,
    dropDetail: () => setDust(dustBuffers(galaxy, tint.toArray(), LOW)),
    setDim(d) {
      group.children.forEach((o) => o.isSprite && (o.material.opacity = o.userData.baseOpacity * d));
    },
  };
}
