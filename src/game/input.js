// Mouse (steers towards the cursor) + keyboard + touch joystick, merged into one flight input.
// One-shot actions (land, map, escape) go through callbacks.
export function createInput(canvas, touch, { onLand, onMap, onEscape, canSteer = () => true, settings = { sens: 1, invert: false } }) {
  const keys = new Set();
  const aim = { x: 0, y: 0, on: false }; // cursor offset from the screen centre, -1..1
  const stick = { x: 0, y: 0 };
  const held = { thrust: false, brake: false, turbo: false, up: false, down: false };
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

  // the ship turns towards the cursor while it is over the view (not over panels); touch uses the joystick
  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') return;
    aim.x = (e.clientX / innerWidth) * 2 - 1;
    aim.y = (e.clientY / innerHeight) * 2 - 1;
    aim.on = true;
  });
  canvas.addEventListener('pointerleave', () => { aim.on = false; });
  const dead = (v) => (Math.abs(v) < 0.12 ? 0 : (v - Math.sign(v) * 0.12) / 0.88); // centre of the screen = fly straight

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
  const mouse = (axis) => (aim.on && canSteer() ? dead(aim[axis]) * settings.sens : 0);
  return {
    // true while the player is steering or throttling (cancels the autopilot)
    aim,
    get active() { return k('KeyW', 'KeyS', 'KeyA', 'KeyD', 'KeyR', 'KeyF', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight') || held.thrust || held.brake || Math.hypot(stick.x, stick.y) > 0.2; },
    read() {
      return {
        thrust: k('KeyW') || held.thrust,
        brake: k('KeyS') || held.brake,
        turbo: k('ShiftLeft', 'ShiftRight') || held.turbo,
        yaw: clamp((k('KeyA', 'ArrowLeft') ? 1 : 0) - (k('KeyD', 'ArrowRight') ? 1 : 0) - mouse('x') - stick.x),
        pitch: clamp((k('ArrowUp') ? 1 : 0) - (k('ArrowDown') ? 1 : 0) - (mouse('y') + stick.y) * (settings.invert ? -1 : 1)),
        lift: (k('KeyR') || held.up ? 1 : 0) - (k('KeyF') || held.down ? 1 : 0), // straight up/down along the ship's own up
      };
    },
  };
}
