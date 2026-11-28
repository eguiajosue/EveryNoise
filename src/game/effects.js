import * as THREE from 'three';
import { CRUISE } from './ship.js';

const STREAKS = 140, PULSES = 8;

// Short-lived visual feedback: speed streaks at turbo, an expanding ring when a star is discovered.
export function createEffects(scene, camera) {
  // streaks live in camera space: a tube of short lines rushing past the view
  const pos = new Float32Array(STREAKS * 6), seeds = [];
  for (let k = 0; k < STREAKS; k++) {
    const a = Math.random() * Math.PI * 2, r = 0.35 + Math.random() * 1.2;
    seeds.push({ x: Math.cos(a) * r, y: Math.sin(a) * r, z: -Math.random() * 6 });
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const streaks = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: 0x9fdcff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
  streaks.frustumCulled = false;
  scene.add(streaks);

  const ringTex = (() => {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d');
    g.strokeStyle = '#fff';
    g.lineWidth = 6;
    g.shadowColor = '#fff';
    g.shadowBlur = 12;
    g.beginPath(); g.arc(64, 64, 52, 0, Math.PI * 2); g.stroke();
    return new THREE.CanvasTexture(c);
  })();
  const pulses = Array.from({ length: PULSES }, () => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: ringTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }));
    s.visible = false;
    scene.add(s);
    return { s, t: 1 };
  });
  let next = 0;

  return {
    pulse(position, color) {
      const p = pulses[next++ % PULSES];
      p.t = 0;
      p.s.position.copy(position);
      p.s.material.color.copy(color);
      p.s.visible = true;
    },
    update(dt, speed) {
      const k = Math.max(0, Math.min(1, (speed - CRUISE - 2) / 20)); // 0 at cruise, 1 deep in turbo
      streaks.material.opacity = k * 0.45;
      streaks.visible = k > 0.01;
      if (streaks.visible) {
        streaks.position.copy(camera.position);
        streaks.quaternion.copy(camera.quaternion);
        const len = 0.15 + k * 0.9;
        seeds.forEach((s, i) => {
          s.z += speed * dt * 0.25;
          if (s.z > 0.5) s.z -= 6.5;
          pos.set([s.x, s.y, s.z, s.x, s.y, s.z - len], i * 6);
        });
        geo.attributes.position.needsUpdate = true;
      }
      for (const p of pulses) {
        if (!p.s.visible) continue;
        p.t += dt / 0.9;
        p.s.scale.setScalar(0.1 + p.t * 1.4);
        p.s.material.opacity = Math.max(0, 1 - p.t) * 0.4;
        if (p.t >= 1) p.s.visible = false;
      }
    },
  };
}
