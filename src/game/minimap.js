import * as THREE from 'three';

const RADAR_RANGE = 10; // world units shown around the ship

// Corner radar (ship-relative, forward = up) and a full universe map toggled with M.
export function createMinimap({ radar, map, mapPanel, network, known, ship, onPickGalaxy }) {
  const rc = radar.getContext('2d'), mc = map.getContext('2d');
  const { galaxies, genres, families, colors } = network;
  const inv = new THREE.Quaternion(), v = new THREE.Vector3(), w = new THREE.Vector3();
  const css = (c, a = 1) => `rgba(${(c.r * 255) | 0},${(c.g * 255) | 0},${(c.b * 255) | 0},${a})`;
  const famColor = families.map((f) => new THREE.Color(f.color));
  let open = false, mapView = null;

  const fit = (canvas) => {
    const dpr = Math.min(2, devicePixelRatio || 1), r = canvas.getBoundingClientRect();
    if (canvas.width !== Math.round(r.width * dpr)) { canvas.width = Math.round(r.width * dpr); canvas.height = Math.round(r.height * dpr); }
    return { W: canvas.width, H: canvas.height, dpr };
  };
  // galaxy names stay hidden until you discover something in them
  const found = () => {
    const per = families.map(() => 0);
    genres.forEach((g, i) => known(i) && !network.hubs.has(i) && per[g.family]++);
    return per;
  };

  function drawRadar(target) {
    const { W, H, dpr } = fit(radar);
    const R = W / 2, s = (R - 10 * dpr) / RADAR_RANGE;
    rc.clearRect(0, 0, W, H);
    rc.fillStyle = 'rgba(4,10,24,0.72)';
    rc.beginPath(); rc.arc(R, R, R - 1, 0, Math.PI * 2); rc.fill();
    rc.strokeStyle = 'rgba(0,240,255,0.25)';
    for (const f of [1, 0.5]) { rc.beginPath(); rc.arc(R, R, (R - 10 * dpr) * f, 0, Math.PI * 2); rc.stroke(); }
    inv.copy(ship.quaternion).invert();
    galaxies.forEach((G, gi) => {
      v.copy(G.tilt.position).sub(ship.position).applyQuaternion(inv);
      const d = v.length();
      if (d > RADAR_RANGE + G.radius * 1.6) {
        // far galaxy: a coloured arrow on the rim pointing at it
        const a = Math.atan2(v.z, v.x);
        rc.save();
        rc.translate(R + Math.cos(a) * (R - 6 * dpr), R + Math.sin(a) * (R - 6 * dpr));
        rc.rotate(a);
        rc.fillStyle = css(famColor[gi], 0.9);
        rc.beginPath(); rc.moveTo(5 * dpr, 0); rc.lineTo(-4 * dpr, -4 * dpr); rc.lineTo(-4 * dpr, 4 * dpr); rc.fill();
        rc.restore();
        return;
      }
      for (const i of G.ids) {
        network.position(i, w).sub(ship.position).applyQuaternion(inv);
        if (Math.abs(w.x) > RADAR_RANGE || Math.abs(w.z) > RADAR_RANGE) continue;
        rc.fillStyle = known(i) ? css(colors[i]) : 'rgba(120,130,150,0.45)';
        const x = R + w.x * s, y = R + w.z * s;
        rc.fillRect(x - dpr, y - dpr, (i === target ? 4 : 2) * dpr, (i === target ? 4 : 2) * dpr);
        // height: a stalk up for stars above the ship, down for below
        if (Math.abs(w.y) > 0.4) rc.fillRect(x - dpr / 2, y, dpr, -Math.max(-10, Math.min(10, w.y * 2.5)) * dpr);
      }
    });
    // ship
    rc.fillStyle = '#00f0ff';
    rc.beginPath(); rc.moveTo(R, R - 7 * dpr); rc.lineTo(R - 5 * dpr, R + 5 * dpr); rc.lineTo(R + 5 * dpr, R + 5 * dpr); rc.fill();
  }

  function drawMap() {
    const { W, H, dpr } = fit(map);
    mc.clearRect(0, 0, W, H);
    const extent = 95, s = Math.min(W, H) / 2 / extent, cx = W / 2, cy = H / 2;
    const per = found();
    mapView = { s, cx, cy };
    galaxies.forEach((G, gi) => {
      const x = cx + G.tilt.position.x * s, y = cy + G.tilt.position.z * s;
      const g = mc.createRadialGradient(x, y, 0, x, y, G.radius * s * 1.3);
      g.addColorStop(0, css(famColor[gi], per[gi] ? 0.75 : 0.35));
      g.addColorStop(1, css(famColor[gi], 0));
      mc.fillStyle = g;
      mc.beginPath(); mc.arc(x, y, G.radius * s * 1.3, 0, Math.PI * 2); mc.fill();
      mc.fillStyle = per[gi] ? '#dff8ff' : '#7c8fa6';
      mc.font = `${12 * dpr}px system-ui, sans-serif`;
      mc.textAlign = 'center';
      mc.fillText(per[gi] ? `${families[gi].name} · ${Math.round((100 * per[gi]) / G.ids.length)}%` : '???', x, y + G.radius * s * 1.3 + 14 * dpr);
    });
    // ship, pointing along its heading on the map plane
    const f = ship.forward(v);
    const a = Math.atan2(f.z, f.x), x = cx + ship.position.x * s, y = cy + ship.position.z * s;
    mc.save();
    mc.translate(x, y); mc.rotate(a);
    mc.fillStyle = '#00f0ff';
    mc.shadowColor = '#00f0ff'; mc.shadowBlur = 10 * dpr;
    mc.beginPath(); mc.moveTo(9 * dpr, 0); mc.lineTo(-6 * dpr, -6 * dpr); mc.lineTo(-6 * dpr, 6 * dpr); mc.fill();
    mc.restore();
  }

  map.addEventListener('click', (e) => {
    if (!mapView) return;
    const r = map.getBoundingClientRect(), dpr = map.width / r.width;
    const px = (e.clientX - r.left) * dpr, py = (e.clientY - r.top) * dpr;
    let best = -1, bd = 40 * dpr;
    galaxies.forEach((G, gi) => {
      const d = Math.hypot(mapView.cx + G.tilt.position.x * mapView.s - px, mapView.cy + G.tilt.position.z * mapView.s - py);
      if (d < bd) { bd = d; best = gi; }
    });
    if (best >= 0) { toggle(false); onPickGalaxy(best); }
  });

  function toggle(v = !open) {
    open = v;
    mapPanel.hidden = !open;
    if (open) drawMap();
  }

  let t = 0;
  return {
    toggle,
    get open() { return open; },
    update(dt, target) {
      if ((t += dt) < 1 / 15) return; // 15 fps is plenty for a map
      t = 0;
      drawRadar(target);
      if (open) drawMap();
    },
  };
}
