import './style.css';
import { createScene } from './scene.js';
import { createNetwork } from './network.js';
import { createLabels } from './labels.js';
import { createInteraction } from './interaction.js';
import { createPlayer } from './player.js';
import { createFilters } from './filters.js';
import { createSky } from './universe/sky.js';

const $ = (id) => document.getElementById(id);

async function start() {
  let ctx;
  try {
    ctx = createScene($('scene'));
  } catch {
    $('enter').textContent = 'Tu navegador no soporta WebGL';
    return;
  }
  const { scene, camera, controls, render, setFocus, renderer, lowerQuality } = ctx;
  const frames = [];
  let quality = 2;
  if (window.innerWidth < window.innerHeight) camera.position.multiplyScalar(1.7); // portrait: start further out

  const data = await fetch(`${import.meta.env.BASE_URL}genres.json`).then((r) => r.json());
  const sky = createSky();
  scene.add(sky);
  const network = createNetwork(data, scene, { quality: window.innerWidth < 700 ? 0.5 : 1 });
  const labels = createLabels($('labels'), network);
  $('count').textContent = `${network.count.toLocaleString('es')} géneros`;
  $('intro-count').textContent = network.count.toLocaleString('es');
  $('genre-list').append(...network.families.map((f) => new Option(f.name)), ...network.genres.map((g) => new Option(g.name)));

  const player = createPlayer(scene, camera, {
    panel: $('player-panel'), cover: $('pp-cover'), genre: $('pp-genre'), title: $('pp-title'), artist: $('pp-artist'),
    bar: $('pp-bar'), source: $('pp-source'), toggle: $('pp-toggle'), close: $('pp-close'),
    onClose: () => interaction.exit(),
  });

  const interaction = createInteraction({
    camera, controls, network, canvas: $('scene'), cursorEl: $('cursor'),
    onSelect: (i) => {
      $('hint').style.opacity = '0';
      $('orbit-hint').classList.add('on');
      network.setFocused(i);
      player.open(network.genres[i], network.position(i), network.colors[i]);
    },
    onExit: () => {
      player.close();
      network.setFocused(-1);
      $('orbit-hint').classList.remove('on');
    },
  });

  // Picking a genre in the tree or the search: filter its sector, make the orb glow and frame it.
  const pick = (i) => {
    const g = network.genres[i];
    network.setFilter(g.family);
    network.setSelected(i);
    filters.show(i);
    interaction.frame(i, network.frameDistance(i));
    $('hint').style.opacity = '0';
  };
  const clearFilter = () => {
    network.setFilter(-1);
    network.setSelected(-1);
    filters.clear();
    interaction.exit();
    controls.autoRotate = true;
  };
  const filters = createFilters({ panel: $('filters'), tree: $('tree'), crumbs: $('crumbs'), network, onPick: pick, onClear: clearFilter });
  if (window.innerWidth < 600) $('filters').classList.remove('open');

  const byName = new Map(network.genres.map((g, i) => [g.name.toLowerCase(), i]));
  network.families.forEach((f) => byName.set(f.name.toLowerCase(), f.hub));
  $('search').addEventListener('submit', (e) => {
    e.preventDefault();
    $('search-input').dispatchEvent(new Event('change'));
  });
  $('search-input').addEventListener('change', (e) => {
    const i = byName.get(e.target.value.trim().toLowerCase());
    if (i !== undefined) { pick(i); e.target.blur(); }
  });
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space' && document.activeElement?.tagName !== 'INPUT' && document.activeElement?.tagName !== 'BUTTON') {
      e.preventDefault();
      player.toggle();
    }
  });

  const enter = $('enter');
  enter.disabled = false;
  enter.textContent = 'Entrar';
  enter.addEventListener('click', () => {
    player.unlock();
    $('intro').classList.add('gone');
    controls.autoRotate = true;
  }, { once: true });

  // Expose a small hook for automated checks.
  window.__app = { network, interaction, player, camera, controls, pick };

  let lastT = performance.now();
  renderer_loop();
  function renderer_loop() {
    requestAnimationFrame(renderer_loop);
    const now = performance.now();
    const dt = Math.min(0.1, (now - lastT) / 1000);
    lastT = now;
    const t = now / 1000;
    if (!interaction.flying) controls.update(dt);
    camera.updateMatrixWorld();
    network.update(t, dt, camera, window.innerHeight * renderer.getPixelRatio(), {
      paused: interaction.flying || interaction.focused >= 0 || interaction.hovered >= 0 || network.selected >= 0,
    });
    network.project(camera, window.innerWidth, window.innerHeight);
    interaction.update(dt, now);
    const avoid = player.update(dt, t);
    const f = interaction.focused;
    setFocus(f >= 0 && !interaction.flying ? camera.position.distanceTo(network.position(f)) : 0, dt);
    labels.update(now, window.innerWidth, window.innerHeight, interaction.hovered, avoid);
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
