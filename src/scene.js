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
  // filmic tone mapping compresses bright cores instead of burning them to white
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.85;
  renderer.setClearColor(0x02030a, 1);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(55, 1, 0.01, 2000);
  camera.position.set(0, 50, 135);

  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.minDistance = 0.4;
  controls.maxDistance = 320;
  controls.autoRotateSpeed = 0.35;
  controls.zoomSpeed = 1.2;


  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  // Depth of field: only on while zoomed into an orb, so the background goes soft.
  const bokeh = new BokehPass(scene, camera, { focus: 2, aperture: 0, maxblur: 0.012 });
  bokeh.enabled = false;
  composer.addPass(bokeh);
  // Gentle bloom: orbs glow enough to tell apart without dazzling.
  composer.addPass(new UnrealBloomPass(new THREE.Vector2(1, 1), 0.32, 0.4, 0.78));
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

  // adaptive quality: fewer pixels on slow machines
  const lowerQuality = () => { renderer.setPixelRatio(1); resize(); };

  const setBrightness = (v) => { renderer.toneMappingExposure = 0.85 * v; };

  return { renderer, scene, camera, controls, setFocus, lowerQuality, setBrightness, render: () => composer.render() };
}
