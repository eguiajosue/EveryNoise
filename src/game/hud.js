// On-screen game UI: speed/mode, target reticle, mouse aim line, toasts and the settings panel.
const $ = (id) => document.getElementById(id);
const SETTINGS_KEY = 'everynoise3d:settings';
const MODES = { flight: 'Vuelo', auto: 'Piloto automático', orbit: 'En órbita' };
export const escape = (s) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

export function createHud({ network, known, ship, onBrightness }) {
  const { genres, screen } = network;
  const reticle = $('reticle'), aimLine = $('aim-line'), aimZone = $('aim-zone');

  // settings: mouse sensitivity and inverted vertical axis, remembered per browser
  const settings = { sens: 1, invert: false, bright: 1 };
  try { Object.assign(settings, JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}')); } catch { /* defaults */ }
  $('set-sens').value = settings.sens;
  $('set-invert').checked = settings.invert;
  $('set-bright').value = settings.bright;
  onBrightness(settings.bright);
  const save = () => { try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch { /* not kept */ } };
  $('set-sens').addEventListener('input', (e) => { settings.sens = +e.target.value; save(); });
  $('set-invert').addEventListener('change', (e) => { settings.invert = e.target.checked; save(); });
  $('set-bright').addEventListener('input', (e) => { settings.bright = +e.target.value; onBrightness(settings.bright); save(); });
  $('g-settings').addEventListener('click', () => { $('settings').hidden = !$('settings').hidden; });

  return {
    settings,
    toast(html) {
      const el = Object.assign(document.createElement('div'), { className: 'toast', innerHTML: html });
      $('toasts').prepend(el);
      setTimeout(() => el.remove(), 3000);
      while ($('toasts').children.length > 3) $('toasts').lastChild.remove();
    },
    update(mode, speed, target, aim, energy) {
      $('g-mode').textContent = MODES[mode];
      $('g-energy').style.width = `${energy * 100}%`;
      $('g-energy').classList.toggle('low', energy < 0.2);
      $('g-speed').textContent = `${Math.abs(speed).toFixed(1)} u/s`;

      // aim: a line from the screen centre to the cursor, and the dead zone where you fly straight
      const steering = mode === 'flight' && aim.on;
      aimZone.hidden = aimLine.hidden = !steering;
      if (steering) {
        const dx = (aim.x * innerWidth) / 2, dy = (aim.y * innerHeight) / 2;
        aimLine.style.width = `${Math.hypot(dx, dy)}px`;
        aimLine.style.transform = `rotate(${Math.atan2(dy, dx)}rad)`;
        aimLine.style.opacity = Math.max(Math.abs(aim.x), Math.abs(aim.y)) < 0.12 ? '0' : '0.6';
      }

      reticle.hidden = target < 0 || screen[target * 3 + 2] <= 0;
      if (reticle.hidden) return;
      reticle.style.transform = `translate(${screen[target * 3]}px, ${screen[target * 3 + 1]}px)`;
      reticle.querySelector('.r-name').textContent = known(target) ? genres[target].name : 'Señal desconocida';
      const d = network.position(target).distanceTo(ship.position);
      reticle.querySelector('.r-hint').textContent = mode === 'auto' ? `${d.toFixed(1)} u · en camino` : d < 6 ? `${d.toFixed(1)} u · E para orbitar` : `${d.toFixed(1)} u`;
    },
  };
}
