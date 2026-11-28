import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { BokehPass } from 'three/addons/postprocessing/BokehPass.js';

export function createScene(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
  renderer.setClearColor(0x02030a, 1);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(55, 1, 0.01, 400);
  camera.position.set(0, 3, 30);

  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.minDistance = 0.4;
  controls.maxDistance = 90;
  controls.autoRotateSpeed = 0.35;
  controls.zoomSpeed = 1.2;

  scene.add(createStars());

  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  // Depth of field: only on while zoomed into an orb, so the background goes soft.
  const bokeh = new BokehPass(scene, camera, { focus: 2, aperture: 0, maxblur: 0.012 });
  bokeh.enabled = false;
  composer.addPass(bokeh);
  // Gentle bloom: orbs glow enough to tell apart without dazzling.
  composer.addPass(new UnrealBloomPass(new THREE.Vector2(1, 1), 0.45, 0.35, 0.55));
  composer.addPass(new OutputPass());

  function resize() {
    const w = window.innerWidth, h = window.innerHeight;
    renderer.setSize(w, h, false);
    composer.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  window.addEventListener('resize', resize);
  resize();

  let blur = 0;
  function setFocus(distance, dt) {
    // ease the blur in/out instead of popping
    blur += ((distance ? 1 : 0) - blur) * Math.min(1, dt * 4);
    bokeh.enabled = blur > 0.01;
    if (distance) bokeh.uniforms.focus.value = distance;
    bokeh.uniforms.aperture.value = 0.0025 * blur;
  }

  return { renderer, scene, camera, controls, setFocus, render: () => composer.render() };
}

function createStars(n = 4000) {
  const pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const v = new THREE.Vector3().randomDirection().multiplyScalar(110 + Math.random() * 120);
    pos.set([v.x, v.y, v.z], i * 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  return new THREE.Points(g, new THREE.PointsMaterial({ color: 0x3a5a8c, size: 0.3, sizeAttenuation: true, transparent: true, opacity: 0.7, depthWrite: false }));
}
