import './style.css';
import { createScene } from './scene.js';
import { createNetwork } from './network.js';
import { createLabels } from './labels.js';
import { createInteraction } from './interaction.js';
import { createPlayer } from './player.js';

const $ = (id) => document.getElementById(id);

async function start() {
  let ctx;
  try {
    ctx = createScene($('scene'));
  } catch {
    $('enter').textContent = 'Tu navegador no soporta WebGL';
    return;
  }
  const { scene, camera, controls, render } = ctx;

  const data = await fetch(`${import.meta.env.BASE_URL}genres.json`).then((r) => r.json());
  const network = createNetwork(data, scene);
  const labels = createLabels($('labels'), network);
  $('count').textContent = `${network.count.toLocaleString('es')} géneros`;
  $('intro-count').textContent = network.count.toLocaleString('es');
  $('genre-list').append(...network.genres.map((g) => new Option(g.name)));

  const player = createPlayer(scene, camera, {
    panel: $('player-panel'), cover: $('pp-cover'), genre: $('pp-genre'), title: $('pp-title'), artist: $('pp-artist'),
    bar: $('pp-bar'), source: $('pp-source'), toggle: $('pp-toggle'), close: $('pp-close'),
    onClose: () => interaction.exit(),
  });

  const interaction = createInteraction({
    camera, controls, network, canvas: $('scene'), cursorEl: $('cursor'),
    onSelect: (i) => {
      $('hint').style.opacity = '0';
      player.open(network.genres[i], network.position(i), network.colors[i]);
    },
    onExit: () => player.close(),
  });

  const byName = new Map(network.genres.map((g, i) => [g.name.toLowerCase(), i]));
  $('search').addEventListener('submit', (e) => e.preventDefault());
  $('search-input').addEventListener('change', (e) => {
    const i = byName.get(e.target.value.trim().toLowerCase());
    if (i !== undefined) { interaction.flyTo(i); e.target.blur(); }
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
  window.__app = { network, interaction, player, camera, controls };

  let lastT = performance.now();
  renderer_loop();
  function renderer_loop() {
    requestAnimationFrame(renderer_loop);
    const now = performance.now();
    const dt = Math.min(0.05, (now - lastT) / 1000);
    lastT = now;
    const t = now / 1000;
    if (!interaction.flying) controls.update(dt);
    camera.updateMatrixWorld();
    network.project(camera, window.innerWidth, window.innerHeight);
    interaction.update(dt, now);
    const avoid = player.update(dt, t);
    labels.update(now, window.innerWidth, window.innerHeight, interaction.hovered, avoid);
    network.update(t);
    render();
  }
}

start();
