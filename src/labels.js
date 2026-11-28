// DOM labels for the most relevant genres on screen: popular ones and the ones close to the camera.
const POOL = 70;

export function createLabels(container, network) {
  const { count, genres, screen, colors } = network;
  const els = Array.from({ length: POOL }, () => {
    const el = document.createElement('div');
    el.className = 'label';
    el.style.opacity = '0';
    container.appendChild(el);
    return el;
  });
  // Sector names float over their hubs and are always shown.
  const famEls = network.families.map((f) => {
    const el = document.createElement('div');
    el.className = 'label family';
    el.textContent = f.name;
    el.style.color = f.color;
    container.appendChild(el);
    return el;
  });
  let assigned = new Array(POOL).fill(-1);
  let last = 0;
  const score = new Float32Array(count);
  const idx = Array.from({ length: count }, (_, i) => i);

  function choose(w, h, skip) {
    for (let i = 0; i < count; i++) {
      const d = screen[i * 3 + 2], x = screen[i * 3], y = screen[i * 3 + 1];
      const f = network.filter;
      score[i] = d > 0 && d < 40 && (f < 0 || genres[i].family === f) && !network.hubs.has(i) && x > -50 && x < w + 50 && y > -20 && y < h + 20 && i !== skip ? (0.15 + genres[i].pop) / (d * d) : 0;
    }
    idx.sort((a, b) => score[b] - score[a]);
    const next = idx.slice(0, POOL).filter((i) => score[i] > 0);
    // keep labels that stay chosen in the same element to avoid flicker
    const keep = new Set(next);
    const free = [];
    assigned = assigned.map((i, k) => (keep.has(i) ? (keep.delete(i), i) : (free.push(k), -1)));
    for (const i of keep) {
      const k = free.shift();
      if (k === undefined) break;
      assigned[k] = i;
      els[k].textContent = genres[i].name;
      els[k].style.color = `#${colors[i].getHexString()}`;
    }
  }

  return {
    // avoid: {x, y, r} screen circle (the player) where labels are hidden
    update(now, w, h, skip = -1, avoid = null) {
      if (now - last > 220) { choose(w, h, skip); last = now; }
      container.classList.toggle('focus', !!avoid);
      network.families.forEach((f, k) => {
        const i = f.hub, d = screen[i * 3 + 2], el = famEls[k];
        const dim = network.filter >= 0 && network.filter !== k;
        el.style.opacity = d <= 0 || i === skip ? '0' : String(dim ? 0.15 : Math.max(0.35, Math.min(1, 30 / d)));
        el.style.transform = `translate(${screen[i * 3]}px, ${screen[i * 3 + 1]}px) translate(-50%, -160%) scale(${Math.max(0.55, Math.min(1.3, 24 / Math.max(d, 1)))})`;
      });
      assigned.forEach((i, k) => {
        const el = els[k];
        if (i < 0 || i === skip || screen[i * 3 + 2] <= 0 || (avoid && Math.hypot(screen[i * 3] - avoid.x, screen[i * 3 + 1] - avoid.y) < avoid.r)) { el.style.opacity = '0'; return; }
        const d = screen[i * 3 + 2];
        const size = Math.max(0.75, Math.min(1.6, (1.6 + genres[i].pop * 2) / Math.sqrt(d)));
        el.style.transform = `translate(${screen[i * 3] + 8}px, ${screen[i * 3 + 1] - 8}px) scale(${size})`;
        el.style.opacity = String(Math.max(0.15, Math.min(0.95, 2.2 / d)));
      });
    },
  };
}
