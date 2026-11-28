// Keyboard + mouse (pointer lock) + touch joystick, merged into one flight input.
// One-shot actions (land, map, escape) go through callbacks.
export function createInput(canvas, touch, { onLand, onMap, onEscape, canLock = () => true }) {
  const keys = new Set();
  const aim = { x: 0, y: 0 }; // mouse movement, decays back to 0
  const stick = { x: 0, y: 0 };
  const held = { thrust: false, brake: false, turbo: false };
  const typing = () => ['INPUT', 'TEXTAREA'].includes(document.activeElement?.tagName);

  window.addEventListener('keydown', (e) => {
    if (typing()) return;
    if (e.code === 'KeyE') onLand();
    else if (e.code === 'KeyM') onMap();
    else if (e.code === 'Escape') onEscape();
    keys.add(e.code);
    if (e.code.startsWith('Arrow')) e.preventDefault();
  });
  window.addEventListener('keyup', (e) => keys.delete(e.code));
  window.addEventListener('blur', () => keys.clear());

  // click the view to steer with the mouse; Esc releases it (browser default)
  canvas.addEventListener('click', () => {
    if (canLock() && matchMedia('(pointer: fine)').matches && document.pointerLockElement !== canvas) canvas.requestPointerLock?.()?.catch?.(() => {});
  });
  document.addEventListener('mousemove', (e) => {
    if (document.pointerLockElement !== canvas) return;
    aim.x += e.movementX;
    aim.y += e.movementY;
  });

  if (touch) {
    const knob = touch.stick.firstElementChild;
    let id = null;
    const move = (e) => {
      const r = touch.stick.getBoundingClientRect();
      const x = (e.clientX - r.left - r.width / 2) / (r.width / 2), y = (e.clientY - r.top - r.height / 2) / (r.height / 2);
      const len = Math.max(1, Math.hypot(x, y));
      stick.x = x / len; stick.y = y / len;
      knob.style.transform = `translate(${stick.x * 30}px, ${stick.y * 30}px)`;
    };
    touch.stick.addEventListener('pointerdown', (e) => { id = e.pointerId; touch.stick.setPointerCapture(id); move(e); });
    touch.stick.addEventListener('pointermove', (e) => e.pointerId === id && move(e));
    const release = () => { id = null; stick.x = stick.y = 0; knob.style.transform = ''; };
    touch.stick.addEventListener('pointerup', release);
    touch.stick.addEventListener('pointercancel', release);
    for (const [name, el] of Object.entries(touch.buttons)) {
      el.addEventListener('pointerdown', (e) => { e.preventDefault(); held[name] = true; });
      for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) el.addEventListener(ev, () => { held[name] = false; });
    }
    touch.land.addEventListener('click', onLand);
  }

  const k = (...codes) => codes.some((c) => keys.has(c));
  const clamp = (v) => Math.max(-1, Math.min(1, v));
  return {
    // true while the player is steering or throttling (cancels the autopilot)
    get active() { return k('KeyW', 'KeyS', 'KeyA', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight') || held.thrust || held.brake || Math.hypot(stick.x, stick.y) > 0.2 || Math.hypot(aim.x, aim.y) > 40; },
    read(dt) {
      const decay = Math.exp(-dt * 7);
      const state = {
        thrust: k('KeyW', 'ArrowUp') || held.thrust,
        brake: k('KeyS', 'ArrowDown') || held.brake,
        turbo: k('ShiftLeft', 'ShiftRight') || held.turbo,
        yaw: clamp((k('KeyA', 'ArrowLeft') ? 1 : 0) - (k('KeyD', 'ArrowRight') ? 1 : 0) - aim.x * 0.012 - stick.x),
        pitch: clamp(-aim.y * 0.012 - stick.y),
      };
      aim.x *= decay; aim.y *= decay;
      return state;
    },
  };
}
