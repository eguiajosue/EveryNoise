import * as THREE from 'three';
import { findTrack } from './music.js';

const BARS = 64;

// 3D holographic player: spinning vinyl with the cover, an audio-reactive ring of bars, and a DOM info panel.
export function createPlayer(scene, camera, ui) {
  const group = new THREE.Group();
  group.visible = false;
  group.renderOrder = 10;
  scene.add(group);

  const disc = new THREE.Group();
  group.add(disc);
  const vinyl = new THREE.Mesh(new THREE.CircleGeometry(0.42, 96), new THREE.MeshBasicMaterial({ map: grooveTexture(), transparent: true }));
  disc.add(vinyl);
  const coverMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const cover = new THREE.Mesh(new THREE.CircleGeometry(0.17, 64), coverMat);
  cover.position.z = 0.002;
  disc.add(cover);
  const hole = new THREE.Mesh(new THREE.CircleGeometry(0.012, 24), new THREE.MeshBasicMaterial({ color: 0x000000 }));
  hole.position.z = 0.004;
  disc.add(hole);

  const glowMat = new THREE.MeshBasicMaterial({ color: 0x00f0ff, transparent: true, opacity: 0.85, side: THREE.DoubleSide });
  const halo = new THREE.Mesh(new THREE.RingGeometry(0.43, 0.445, 128), glowMat);
  group.add(halo);

  const barMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const bars = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.018, 1), barMat, BARS);
  group.add(bars);
  const barColor = new THREE.Color();
  for (let i = 0; i < BARS; i++) bars.setColorAt(i, barColor.setHSL(0.5 + (i / BARS) * 0.4, 1, 0.6));
  // Always draw the player on top of the network.
  // Always draw the player on top of the network: transparent + no depth test + ordered after the synapses.
  let order = 10;
  group.traverse((o) => { if (o.material) { Object.assign(o.material, { depthTest: false, depthWrite: false, transparent: true }); o.renderOrder = order++; } });

  // Two audio elements: one routed through an analyser (needs CORS), one plain fallback.
  const fx = new Audio(); fx.crossOrigin = 'anonymous';
  const plain = new Audio();
  let audio = fx, ctx = null, analyser = null, freq = null, useAnalyser = false;
  for (const a of [fx, plain]) {
    a.addEventListener('play', () => sync());
    a.addEventListener('pause', () => sync());
    a.addEventListener('ended', () => sync());
  }

  let token = 0, openT = 0, spin = 0, current = null;
  const avoid = { x: 0, y: 0, r: 0 };
  const tmp = new THREE.Vector3(), right = new THREE.Vector3(), anchor = new THREE.Vector3();

  ui.toggle.addEventListener('click', () => toggle());
  ui.close.addEventListener('click', () => ui.onClose());

  function unlock() {
    // Must run inside a user gesture (the "Entrar" button).
    try {
      ctx = new AudioContext();
      analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      freq = new Uint8Array(analyser.frequencyBinCount);
      ctx.createMediaElementSource(fx).connect(analyser);
      analyser.connect(ctx.destination);
    } catch {
      ctx = null; analyser = null;
    }
  }

  async function playUrl(url, my) {
    for (const a of [fx, plain]) a.pause();
    if (analyser) {
      try {
        fx.src = url;
        await fx.play();
        if (my !== token) return;
        audio = fx; useAnalyser = true;
        ctx.resume();
        return sync();
      } catch (e) {
        if (my !== token || e.name === 'NotAllowedError') return sync();
      }
    }
    // The CDN didn't allow CORS: play without the analyser, the bars fall back to a simulation.
    audio = plain; useAnalyser = false;
    plain.src = url;
    try { await plain.play(); } catch { /* autoplay blocked: user can press play */ }
    sync();
  }

  function sync() {
    const playing = current?.preview && !audio.paused && !audio.ended;
    ui.toggle.textContent = playing ? '❚❚' : '▶';
    ui.toggle.disabled = !current?.preview;
  }

  function toggle() {
    if (!current?.preview) return;
    if (audio.paused) { ctx?.resume(); audio.play().catch(() => {}); } else audio.pause();
  }

  // disc: false = only the docked panel (previews of genres discovered in flight)
  async function open(genre, position, color, { disc = true } = {}) {
    const my = ++token;
    current = null;
    for (const a of [fx, plain]) a.pause();
    anchor.copy(position);
    group.visible = disc;
    ui.panel.classList.toggle('docked', !disc);
    if (!disc) ui.panel.style.transform = '';
    openT = 0;
    glowMat.color.copy(color);
    coverMat.map = genreTexture(genre.name, color);
    coverMat.needsUpdate = true;
    ui.panel.hidden = false;
    ui.genre.textContent = genre.name;
    ui.title.textContent = 'Buscando canción…';
    ui.artist.textContent = genre.artist ? `ej. ${genre.artist}` : '';
    ui.cover.removeAttribute('src');
    ui.source.textContent = '';
    ui.bar.style.width = '0';
    sync();

    const track = await findTrack(genre);
    if (my !== token) return; // a newer genre was opened meanwhile
    current = track;
    if (!track) {
      ui.title.textContent = 'Sin preview disponible';
      ui.artist.textContent = 'Prueba con otro género cercano';
      return sync();
    }
    ui.title.textContent = track.title;
    ui.artist.textContent = track.artist;
    ui.source.textContent = `Preview de 30 s · ${track.source === 'deezer' ? 'Deezer' : 'iTunes'}`;
    if (track.cover) {
      ui.cover.src = track.cover;
      new THREE.TextureLoader().setCrossOrigin('anonymous').load(track.cover, (tex) => {
        if (my !== token) return tex.dispose();
        tex.colorSpace = THREE.SRGBColorSpace;
        coverMat.map = tex;
        coverMat.needsUpdate = true;
      });
    }
    playUrl(track.preview, my);
  }

  function close() {
    token++;
    current = null;
    for (const a of [fx, plain]) a.pause();
    group.visible = false;
    ui.panel.hidden = true;
  }

  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3();
  const zAxis = new THREE.Vector3(0, 0, 1);
  function update(dt, t) {
    if (!group.visible) return null;
    openT = Math.min(1, openT + dt / 0.7);
    const k = 1 + 2.7 * (openT - 1) ** 3 + 1.7 * (openT - 1) ** 2; // easeOutBack

    // Float beside the node, facing the camera.
    right.set(1, 0, 0).applyQuaternion(camera.quaternion);
    const dist = camera.position.distanceTo(anchor);
    const scale = THREE.MathUtils.clamp(dist / 1.5, 0.2, 6) * 0.6;
    group.position.copy(anchor); // the disc sits where the star was
    group.position.y += Math.sin(t * 1.6) * 0.012 * scale;
    group.quaternion.copy(camera.quaternion);
    group.scale.setScalar(scale * Math.max(0.001, k));

    const playing = current?.preview && !audio.paused;
    spin += dt * (playing ? 2.2 : 0.25);
    disc.rotation.z = -spin;
    halo.material.opacity = 0.55 + Math.sin(t * 3) * 0.2;

    if (useAnalyser && playing && analyser) analyser.getByteFrequencyData(freq);
    for (let i = 0; i < BARS; i++) {
      let v;
      if (useAnalyser && playing && freq) v = freq[Math.floor((i / BARS) * freq.length * 0.7)] / 255;
      else v = playing ? 0.25 + 0.35 * Math.abs(Math.sin(t * 5 + i * 0.7) * Math.sin(t * 2.3 + i * 0.13)) : 0.04 + 0.03 * Math.sin(t * 2 + i);
      const a = (i / BARS) * Math.PI * 2;
      const h = 0.02 + v * 0.32;
      q.setFromAxisAngle(zAxis, a - Math.PI / 2);
      p.set(Math.cos(a) * (0.47 + h / 2), Math.sin(a) * (0.47 + h / 2), 0);
      m4.compose(p, q, s.set(1, h, 1));
      bars.setMatrixAt(i, m4);
    }
    bars.instanceMatrix.needsUpdate = true;

    if (audio.duration) ui.bar.style.width = `${(audio.currentTime / audio.duration) * 100}%`;

    // Screen circle covered by the disc, so labels can stay out of it.
    const c = group.position.clone().project(camera), e = group.position.clone().addScaledVector(right, scale * 0.85).project(camera);
    const w0 = window.innerWidth, h0 = window.innerHeight;
    avoid.x = (c.x * 0.5 + 0.5) * w0; avoid.y = (-c.y * 0.5 + 0.5) * h0; avoid.r = Math.abs(e.x - c.x) * 0.5 * w0;

    // Anchor the DOM panel under the disc.
    tmp.copy(group.position).addScaledVector(new THREE.Vector3(0, -1, 0).applyQuaternion(camera.quaternion), scale * 0.95).project(camera);
    const w = window.innerWidth, h = window.innerHeight, pw = ui.panel.offsetWidth, ph = ui.panel.offsetHeight;
    const x = THREE.MathUtils.clamp((tmp.x * 0.5 + 0.5) * w - pw / 2, 16, w - pw - 16);
    const y = THREE.MathUtils.clamp((-tmp.y * 0.5 + 0.5) * h, 70, h - ph - 56);
    ui.panel.style.transform = `translate(${x}px, ${y}px)`;
    return avoid;
  }

  return { open, close, toggle, unlock, update, get playing() { return !!current?.preview && !audio.paused; } };
}

function grooveTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d');
  g.fillStyle = '#05070d';
  g.beginPath(); g.arc(256, 256, 256, 0, Math.PI * 2); g.fill();
  for (let r = 110; r < 252; r += 3) {
    g.strokeStyle = `rgba(120, 200, 255, ${0.04 + Math.random() * 0.06})`;
    g.beginPath(); g.arc(256, 256, r, 0, Math.PI * 2); g.stroke();
  }
  // a sheen so the spin is visible
  const sheen = g.createConicGradient(0, 256, 256);
  sheen.addColorStop(0, 'rgba(0,240,255,0.18)'); sheen.addColorStop(0.12, 'rgba(0,0,0,0)');
  sheen.addColorStop(0.5, 'rgba(255,43,214,0.14)'); sheen.addColorStop(0.62, 'rgba(0,0,0,0)'); sheen.addColorStop(1, 'rgba(0,240,255,0.18)');
  g.fillStyle = sheen;
  g.beginPath(); g.arc(256, 256, 252, 0, Math.PI * 2); g.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function genreTexture(name, color) {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  const hex = `#${color.getHexString()}`;
  const grad = g.createRadialGradient(128, 128, 10, 128, 128, 128);
  grad.addColorStop(0, '#ffffff'); grad.addColorStop(0.25, hex); grad.addColorStop(1, '#05070d');
  g.fillStyle = grad; g.fillRect(0, 0, 256, 256);
  g.fillStyle = '#fff'; g.font = 'bold 22px system-ui, sans-serif'; g.textAlign = 'center';
  g.fillText(name.length > 18 ? `${name.slice(0, 17)}…` : name, 128, 200);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
