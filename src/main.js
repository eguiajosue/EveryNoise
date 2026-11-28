import './style.css';
import { createScene } from './scene.js';
import { createNetwork } from './network.js';
import { createLabels } from './labels.js';
import { createPlayer } from './player.js';
import { createFilters } from './filters.js';
import { createSky } from './universe/sky.js';
import { createGame } from './game/game.js';
import { createInput } from './game/input.js';
import { createMinimap } from './game/minimap.js';
import { createDiscovery } from './game/discovery.js';

const $ = (id) => document.getElementById(id);
const progress = (p, text) => { $('loading-bar').style.width = `${p}%`; $('loading-text').textContent = text; };
const nextFrame = () => new Promise(requestAnimationFrame); // let the loading screen paint between steps

async function start() {
  let ctx;
  try {
    ctx = createScene($('scene'));
  } catch {
    $('enter').textContent = 'Tu navegador no soporta WebGL';
    return;
  }
  const { scene, camera, controls, render, setFocus, renderer, lowerQuality } = ctx;
  const lowQ = new URLSearchParams(location.search).get('q') === 'low';
  if (lowQ) lowerQuality();
  const frames = [];
  let quality = lowQ ? 0 : 2;

  progress(10, 'Descargando géneros…');
  const data = await fetch(`${import.meta.env.BASE_URL}genres.json`).then((r) => r.json());
  progress(45, 'Generando el universo…');
  await nextFrame();
  const sky = createSky();
  if (lowQ) sky.material.uniforms.uSteps.value = 4;
  scene.add(sky);
  const network = createNetwork(data, scene, { quality: lowQ || window.innerWidth < 700 ? 0.5 : 1 });
  progress(80, 'Encendiendo estrellas…');
  await nextFrame();

  const { genres, families, count, hubs } = network;
  const discovery = createDiscovery(genres.map((g) => g.name));
  // "Todo descubierto": everything shown as known; real progress keeps being saved underneath
  const REVEAL_KEY = 'everynoise3d:revealAll';
  let revealAll = false;
  try { revealAll = localStorage.getItem(REVEAL_KEY) === '1'; } catch { /* storage blocked: default to exploring */ }
  const known = (i) => revealAll || discovery.has(i) || hubs.has(i); // galaxy cores are landmarks
  const total = count.toLocaleString('es');
  const showFound = () => {
    $('g-found').textContent = revealAll ? 'Universo completo' : `${discovery.count.toLocaleString('es')} / ${total} descubiertos`;
    $('g-reveal').textContent = revealAll ? 'Modo exploración' : 'Ver todo descubierto';
  };
  const setReveal = (on) => {
    revealAll = on;
    try { localStorage.setItem(REVEAL_KEY, on ? '1' : '0'); } catch { /* not remembered, still applied */ }
    for (let i = 0; i < count; i++) network.setKnown(i, known(i));
    $('reveal').checked = on;
    showFound();
  };
  setReveal(revealAll);
  $('reveal').addEventListener('change', (e) => setReveal(e.target.checked));
  $('g-reveal').addEventListener('click', () => setReveal(!revealAll));
  const labels = createLabels($('labels'), network, known);
  $('count').textContent = `${total} géneros`;
  $('intro-count').textContent = total;
  $('genre-list').append(...families.map((f) => new Option(f.name)), ...genres.map((g) => new Option(g.name)));

  const player = createPlayer(scene, camera, {
    panel: $('player-panel'), cover: $('pp-cover'), genre: $('pp-genre'), title: $('pp-title'), artist: $('pp-artist'),
    bar: $('pp-bar'), source: $('pp-source'), toggle: $('pp-toggle'), close: $('pp-close'),
    onClose: () => (game.mode === 'orbit' ? game.leaveOrbit() : player.close()),
  });

  const toast = (html) => {
    const el = Object.assign(document.createElement('div'), { className: 'toast', innerHTML: html });
    $('toasts').prepend(el);
    setTimeout(() => el.remove(), 3000);
    while ($('toasts').children.length > 3) $('toasts').lastChild.remove();
  };
  const escape = (s) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

  const modeNames = { flight: 'Vuelo', auto: 'Piloto automático', orbit: 'En órbita' };
  const reticle = $('reticle');
  const game = createGame({
    scene, camera, controls, network, discovery,
    onDiscover: (i) => {
      network.setKnown(i, 1);
      showFound();
      if (!revealAll) toast(`Descubriste <b>${escape(genres[i].name)}</b> · ${escape(families[genres[i].family].name)}`);
    },
    onOrbit: (i) => {
      $('hint').style.opacity = '0';
      $('orbit-hint').classList.add('on');
      network.setFocused(i);
      player.open(genres[i], network.position(i), network.colors[i]);
    },
    onLeaveOrbit: () => {
      player.close();
      network.setFocused(-1);
      $('orbit-hint').classList.remove('on');
    },
    hud: (mode, speed, target) => {
      $('g-mode').textContent = modeNames[mode];
      $('g-speed').textContent = `${Math.abs(speed).toFixed(1)} u/s`;
      const s = network.screen;
      reticle.hidden = target < 0 || s[target * 3 + 2] <= 0;
      if (reticle.hidden) return;
      reticle.style.transform = `translate(${s[target * 3]}px, ${s[target * 3 + 1]}px)`;
      reticle.querySelector('.r-name').textContent = known(target) ? genres[target].name : 'Señal desconocida';
      const d = network.position(target).distanceTo(game.ship.position);
      reticle.querySelector('.r-hint').textContent = mode === 'auto' ? `${d.toFixed(1)} u · en camino` : d < 6 ? `${d.toFixed(1)} u · E para orbitar` : `${d.toFixed(1)} u`;
    },
  });

  const minimap = createMinimap({
    radar: $('radar'), map: $('map-canvas'), mapPanel: $('map'), network, known, ship: game.ship,
    onPickGalaxy: (gi) => game.autopilot(families[gi].hub),
  });
  const input = createInput($('scene'), {
    stick: $('stick'), land: $('t-land'),
    buttons: { thrust: $('t-thrust'), brake: $('t-brake'), turbo: $('t-turbo') },
  }, {
    onLand: () => game.land(),
    onMap: () => minimap.toggle(),
    onEscape: () => (minimap.open ? minimap.toggle(false) : game.leaveOrbit()),
    canSteer: () => game.mode === 'flight', // in orbit the mouse rotates the view instead
  });
  $('t-map').addEventListener('click', () => minimap.toggle());

  // The genre tree and the search are the autopilot: filter the galaxy, make the star glow, fly there.
  const pick = (i) => {
    network.setFilter(genres[i].family);
    network.setSelected(i);
    filters.show(i);
    game.autopilot(i);
    $('hint').style.opacity = '0';
  };
  const clearFilter = () => {
    network.setFilter(-1);
    network.setSelected(-1);
    filters.clear();
  };
  const filters = createFilters({ panel: $('filters'), tree: $('tree'), crumbs: $('crumbs'), network, onPick: pick, onClear: clearFilter });
  if (window.innerWidth < 600) $('filters').classList.remove('open');

  const byName = new Map(genres.map((g, i) => [g.name.toLowerCase(), i]));
  families.forEach((f) => byName.set(f.name.toLowerCase(), f.hub));
  $('search').addEventListener('submit', (e) => {
    e.preventDefault();
    $('search-input').dispatchEvent(new Event('change'));
  });
  $('search-input').addEventListener('change', (e) => {
    const i = byName.get(e.target.value.trim().toLowerCase());
    if (i !== undefined) { pick(i); e.target.blur(); }
  });
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space' && !['INPUT', 'BUTTON'].includes(document.activeElement?.tagName)) {
      e.preventDefault();
      player.toggle();
    }
  });
  window.addEventListener('pagehide', () => discovery.flush());

  progress(100, 'Listo');
  const enter = $('enter');
  enter.disabled = false;
  enter.textContent = 'Despegar';
  enter.addEventListener('click', () => {
    player.unlock();
    $('intro').classList.add('gone');
  }, { once: true });

  // Expose a small hook for automated checks.
  window.__app = { network, game, player, camera, controls, pick, discovery, minimap };

  let lastT = performance.now();
  loop();
  function loop() {
    requestAnimationFrame(loop);
    const now = performance.now();
    const dt = Math.min(0.1, (now - lastT) / 1000);
    lastT = now;
    const t = now / 1000;
    if (game.mode === 'orbit' && !game.cameraMoving) controls.update(dt);
    network.update(t, dt, camera, window.innerHeight * renderer.getPixelRatio(), { paused: game.mode !== 'flight' || network.selected >= 0 });
    game.update(dt, t, input);
    const orbiting = game.mode === 'orbit' && !game.cameraMoving; // after update: you may have just left orbit
    camera.updateMatrixWorld();
    network.project(camera, window.innerWidth, window.innerHeight);
    const avoid = player.update(dt, t);
    setFocus(orbiting ? camera.position.distanceTo(network.position(game.orbit)) : 0, dt);
    labels.update(now, window.innerWidth, window.innerHeight, game.target, avoid);
    minimap.update(dt, game.target);
    sky.position.copy(camera.position);
    sky.material.uniforms.uTime.value = t;
    // adaptive quality: if ~2 s average under ~33 fps, drop resolution first, then the sky's raymarch steps
    frames.push(dt);
    if (frames.reduce((a, b) => a + b, 0) > 2) {
      const avg = frames.reduce((a, b) => a + b) / frames.length;
      frames.length = 0;
      if (avg > 0.03 && quality === 2) { lowerQuality(); quality = 1; }
      else if (avg > 0.03 && quality === 1) { sky.material.uniforms.uSteps.value = 6; quality = 0; }
    }
    render();
  }
}

start();
