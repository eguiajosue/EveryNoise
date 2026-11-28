import * as THREE from 'three';

const DWELL_MS = 500;
const FLY_S = 1.3;
const ORBIT_EXIT = 2.2; // zooming out past this many orbit distances leaves the orbit
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

// Hover picking in screen space with a generous radius, which is what makes the cursor feel "magnetic".
export function createInteraction({ camera, controls, network, canvas, cursorEl, onSelect, onExit }) {
  const { count, screen, radii, genres } = network;
  const ring = cursorEl.querySelector('.ring');
  const nameEl = cursorEl.querySelector('.name');
  // `moved`: hover only counts after the pointer moves, so a still cursor can't chain flights.
  const pointer = { x: -1e4, y: -1e4, inside: false, down: null, moved: false };
  let hovered = -1, dwellStart = 0, focused = -1, fly = null, dragging = false;
  const cur = { x: 0, y: 0 };

  canvas.addEventListener('pointermove', (e) => {
    pointer.moved ||= Math.hypot(e.clientX - pointer.x, e.clientY - pointer.y) > 2;
    pointer.x = e.clientX; pointer.y = e.clientY; pointer.inside = true; pointer.type = e.pointerType;
  });
  canvas.addEventListener('pointerleave', () => { pointer.inside = false; });
  canvas.addEventListener('pointerdown', (e) => { pointer.down = { x: e.clientX, y: e.clientY }; });
  canvas.addEventListener('pointerup', (e) => {
    const d = pointer.down;
    pointer.down = null;
    if (!d || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 6) return; // it was a drag
    if (focused >= 0) return; // in orbit: zoom out to pick another star
    const i = pick(e.clientX, e.clientY);
    if (i >= 0) flyTo(i);
  });
  controls.addEventListener('start', () => { dragging = true; });
  controls.addEventListener('end', () => { dragging = false; });
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape') exit(); });

  function pick(px, py) {
    const focal = window.innerHeight / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2));
    let best = -1, bestScore = 1;
    for (let i = 0; i < count; i++) {
      const d = screen[i * 3 + 2];
      if (d <= 0 || d > 400) continue;
      if (network.filter >= 0 && genres[i].family !== network.filter) continue;
      const r = 12 + (radii[i] * focal) / d; // magnet radius in px
      const dist = Math.hypot(screen[i * 3] - px, screen[i * 3 + 1] - py);
      const s = dist / r + d * 0.004; // slight preference for closer nodes
      if (dist < r && s < bestScore) { best = i; bestScore = s; }
    }
    return best;
  }

  // focus=true: zoom in and open the player; false: just frame the orb (filters / search).
  let orbitDist = 1;
  function flyTo(i, dist = network.focusDistance(i), done = () => { controls.autoRotate = true; onSelect(i); }, focus = true) {
    if (focus) orbitDist = dist;
    const target = network.position(i);
    const dir = camera.position.clone().sub(controls.target).normalize();
    if (!isFinite(dir.x)) dir.set(0, 0, 1);
    fly = {
      t: 0,
      fromPos: camera.position.clone(), fromTarget: controls.target.clone(),
      toPos: target.clone().addScaledVector(dir, dist), toTarget: target, done,
    };
    if (focus) focused = i;
    else if (focused >= 0) { onExit(); focused = -1; }
    pointer.moved = false;
    controls.autoRotate = false;
    controls.enabled = false;
  }

  function exit() {
    if (focused < 0) return;
    flyTo(focused, Math.max(9, orbitDist * 3), () => {}, false);
    controls.autoRotate = true;
  }

  function setHovered(i, now) {
    if (i === hovered) return;
    hovered = i;
    dwellStart = now;
    network.setHover(i);
    nameEl.textContent = i >= 0 ? genres[i].name : '';
    canvas.style.cursor = i >= 0 ? 'pointer' : '';
  }

  const frame = (i, dist) => flyTo(i, dist, () => { controls.autoRotate = false; }, false);

  return {
    flyTo,
    frame,
    get focused() { return focused; },
    exit,
    get hovered() { return hovered; },
    get flying() { return !!fly; },
    update(dt, now) {
      if (fly) {
        fly.t = Math.min(1, fly.t + dt / FLY_S);
        const k = ease(fly.t);
        camera.position.lerpVectors(fly.fromPos, fly.toPos, k);
        controls.target.lerpVectors(fly.fromTarget, fly.toTarget, k);
        if (fly.t >= 1) {
          const done = fly.done;
          fly = null;
          controls.enabled = true;
          done();
        }
      }

      if (focused >= 0 && !fly && camera.position.distanceTo(controls.target) > orbitDist * ORBIT_EXIT) exit();
      const canHover = focused < 0 && pointer.inside && pointer.moved && !dragging && !fly && pointer.type !== 'touch';
      setHovered(canHover ? pick(pointer.x, pointer.y) : -1, now);

      // Magnetic cursor: glide towards the hovered node, fill the ring while dwelling.
      let tx = pointer.x, ty = pointer.y, p = 0;
      if (hovered >= 0) {
        tx = screen[hovered * 3]; ty = screen[hovered * 3 + 1];
        p = hovered === focused ? 1 : Math.min(1, (now - dwellStart) / DWELL_MS);
        if (p >= 1 && hovered !== focused) flyTo(hovered);
      }
      const a = 1 - Math.exp(-dt * 18);
      cur.x += (tx - cur.x) * a; cur.y += (ty - cur.y) * a;
      cursorEl.style.transform = `translate(${cur.x}px, ${cur.y}px)`;
      cursorEl.classList.toggle('on', hovered >= 0);
      ring.style.setProperty('--p', p.toFixed(3));
    },
  };
}
