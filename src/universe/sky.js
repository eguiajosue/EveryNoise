import * as THREE from 'three';

// Deep-space background: a light raymarch through fbm noise for volumetric-looking nebulae, plus a star field.
// uSteps drops on slow machines (see main.js).
export function createSky() {
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: { uSteps: { value: 14 }, uTime: { value: 0 } },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform int uSteps; uniform float uTime;
      varying vec3 vDir;
      float hash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
      float noise(vec3 x) {
        vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
                   mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
      }
      float fbm(vec3 p) { float v = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { v += a * noise(p); p *= 2.03; a *= 0.5; } return v; }
      void main() {
        vec3 d = normalize(vDir);
        vec3 col = vec3(0.0);
        float trans = 1.0;
        // march through a shell of noise: thicker where the fbm is dense
        for (int i = 0; i < 24; i++) {
          if (i >= uSteps) break;
          float t = 1.0 + float(i) * 0.12;
          vec3 p = d * t * 2.2 + vec3(0.0, 0.0, uTime * 0.003);
          float dens = smoothstep(0.52, 0.85, fbm(p * 1.3)) * 0.22;
          vec3 c = mix(vec3(0.35, 0.12, 0.55), vec3(0.05, 0.35, 0.55), noise(p * 0.7));
          c = mix(c, vec3(0.75, 0.25, 0.35), smoothstep(0.6, 0.9, noise(p * 2.1 + 4.0)));
          col += c * dens * trans;
          trans *= 1.0 - dens * 0.6;
        }
        // distant stars: one per cell, few of them bright
        vec3 cell = floor(d * 380.0);
        float h = hash(cell);
        float star = step(0.985, h) * pow(fract(h * 91.7), 6.0) * 2.0;
        col += vec3(star) * mix(vec3(1.0, 0.8, 0.6), vec3(0.7, 0.8, 1.0), fract(h * 13.1));
        gl_FragColor = vec4(col * 0.55 + vec3(0.004, 0.005, 0.012), 1.0);
      }`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(900, 48, 24), material);
  sky.renderOrder = -1;
  sky.frustumCulled = false;
  return sky;
}
