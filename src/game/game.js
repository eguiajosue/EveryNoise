import * as THREE from 'three';
import { createShip, CRUISE } from './ship.js';
import { createEffects } from './effects.js';

const DISCOVER_R = 1.3; // world units around the ship that reveal genres
const ORBIT_EXIT = 2.2; // zooming out past this many orbit distances leaves the orbit
const FLY_S = 1.4;
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

// Modes: 'flight' (you pilot, chase camera), 'auto' (autopilot to a genre), 'orbit' (camera orbits a star, player open).
export function createGame({ scene, camera, controls, network, discovery, hud, onOrbit, onLeaveOrbit, onDiscover }) {
  const ship = createShip(scene);
  const fx = createEffects(scene, camera);
  const found = (i) => { fx.pulse(network.position(i), network.colors[i]); onDiscover(i); };
  const { genres, galaxies, radii } = network;
  let mode = 'flight', autoTarget = -1, orbitIdx = -1, orbitDist = 1, camFly = null, target = -1;
  // the ship's own orbit: circle around `center` in the plane spanned by u, v
  const orb = { center: new THREE.Vector3(), u: new THREE.Vector3(), v: new THREE.Vector3(), n: new THREE.Vector3(), r: 1, angle: 0, blend: 0 };
  const tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3(), desired = new THREE.Vector3(), look = new THREE.Vector3(), up = new THREE.Vector3();

  // start just outside the Pop galaxy, facing it
  const home = galaxies[network.families.findIndex((f) => f.name === 'Pop')] ?? galaxies[0];
  ship.position.copy(home.tilt.position).add(new THREE.Vector3(0, home.radius * 0.6, home.radius * 2.2 + 6));
  ship.group.lookAt(home.tilt.position);
  ship.group.rotateY(Math.PI); // lookAt points +Z at the target; our nose is -Z
  camera.position.copy(ship.position).add(new THREE.Vector3(0, 0.3, 1.2));
  controls.enabled = false;

  // best star ahead of the ship: close and near the centre of view
  let targetT = 0;
  function findTarget() {
    const f = ship.forward(tmp2);
    let best = -1, bestScore = Infinity;
    for (const G of galaxies) {
      if (G.tilt.position.distanceTo(ship.position) > G.radius * 1.8 + 10) continue;
      for (const i of G.ids) {
        network.position(i, tmp).sub(ship.position);
        const d = tmp.length();
        if (d > 9 || d < 0.05) continue;
        const ang = tmp.angleTo(f);
        if (ang > 0.35) continue;
        const score = ang * 4 + d * 0.15;
        if (score < bestScore) { bestScore = score; best = i; }
      }
    }
    return best;
  }

  let discT = 0;
  function discover() {
    for (const G of galaxies) {
      if (G.tilt.position.distanceTo(ship.position) > G.radius * 1.8 + 4) continue;
      for (const i of G.ids) {
        if (discovery.has(i)) continue;
        network.position(i, tmp);
        if (tmp.distanceTo(ship.position) < DISCOVER_R + radii[i] * 4 && discovery.mark(i)) found(i);
      }
    }
  }

  const orbitRadius = (i) => Math.max(0.6, network.focusDistance(i) * 1.25 * 0.45);

  function moveCamera(toPos, toTarget, done) {
    camFly = { t: 0, fromPos: camera.position.clone(), fromTarget: controls.target.clone(), toPos, toTarget, done };
  }

  // Insert the ship into a circular orbit in the plane it arrives in, and bring the camera round to watch it.
  function enterOrbit(i) {
    mode = 'orbit';
    orbitIdx = i;
    autoTarget = -1;
    if (discovery.mark(i)) found(i);
    const star = network.position(i);
    orbitDist = network.focusDistance(i) * 1.25;
    const rel = ship.position.clone().sub(star);
    orb.center.copy(star);
    orb.r = orbitRadius(i);
    orb.n.crossVectors(rel, ship.forward(tmp)).normalize();
    if (!Number.isFinite(orb.n.x) || orb.n.lengthSq() < 0.5) orb.n.set(0, 1, 0); // head-on arrival
    orb.u.copy(rel).addScaledVector(orb.n, -rel.dot(orb.n)).normalize();
    orb.v.crossVectors(orb.n, orb.u);
    orb.angle = 0;
    orb.blend = 0;
    // watch from almost above the orbital plane, so the orbit reads as a ring around the disc (not hidden behind it)
    const view = orb.u.clone().multiplyScalar(0.3).addScaledVector(orb.n, 0.95).normalize();
    moveCamera(star.clone().addScaledVector(view, orbitDist), star, () => {
      controls.enabled = true;
      onOrbit(i);
    });
  }

  function flyOrbit(dt) {
    orb.angle += (dt * 1.1) / Math.sqrt(orb.r); // tighter orbits go round faster
    orb.blend = Math.min(1, orb.blend + dt / 1.2); // ease in from wherever the ship was
    const c = Math.cos(orb.angle), s = Math.sin(orb.angle);
    const p = orb.center.clone().addScaledVector(orb.u, c * orb.r).addScaledVector(orb.v, s * orb.r);
    const tangent = orb.v.clone().multiplyScalar(c).addScaledVector(orb.u, -s);
    ship.pose(p, tangent, orb.n, orb.blend < 1 ? Math.min(1, dt * 4) : 1);
    ship.speed = (1.1 / Math.sqrt(orb.r)) * orb.r; // for the HUD and the trail
  }

  // Break out of orbit along the current heading, from where the ship is: no jumps.
  function leaveOrbit() {
    if (mode !== 'orbit') return;
    onLeaveOrbit(orbitIdx);
    ship.launch(CRUISE);
    controls.enabled = false;
    controls.autoRotate = false;
    camFly = null;
    mode = 'flight';
    orbitIdx = -1;
  }

  function autopilot(i) {
    if (mode === 'orbit') leaveOrbit();
    mode = 'auto';
    autoTarget = i;
  }

  function land() {
    if (mode === 'orbit') return leaveOrbit();
    if (target >= 0 && network.position(target, tmp).distanceTo(ship.position) < 15) autopilot(target);
  }

  return {
    ship,
    get mode() { return mode; },
    get target() { return target; },
    get orbit() { return orbitIdx; },
    get cameraMoving() { return !!camFly; },
    autopilot,
    land,
    leaveOrbit,
    update(dt, t, input) {
      // the pilot taking the controls cancels the autopilot; thrust leaves an orbit
      if (mode === 'auto' && input.active) { mode = 'flight'; autoTarget = -1; }
      const keys = input.read(dt);
      if (mode === 'orbit' && !camFly && (keys.thrust || camera.position.distanceTo(controls.target) > orbitDist * ORBIT_EXIT)) leaveOrbit();

      if (mode === 'flight') {
        ship.fly(dt, keys);
        // turbo eases off inside galaxies and next to the marked star, so you don't overshoot
        let cap = Infinity;
        for (const G of galaxies) if (G.tilt.position.distanceTo(ship.position) < G.radius * 1.4) cap = 8;
        if (target >= 0 && network.position(target, tmp).distanceTo(ship.position) < 2.5) cap = CRUISE;
        if (ship.speed > cap) ship.speed += (cap - ship.speed) * Math.min(1, dt * 3);
      }
      else if (mode === 'auto') {
        const goal = network.position(autoTarget, tmp);
        const stop = orbitRadius(autoTarget) * 1.6; // just outside the orbit
        const dist = goal.distanceTo(ship.position);
        const left = ship.steerTo(dt, goal, Math.min(32, Math.max(0.6, (dist - stop) * 1.2)));
        if (left < stop) enterOrbit(autoTarget);
      }
      else if (mode === 'orbit') flyOrbit(dt);
      // the orbit camera sits further back: show the ship bigger there so it reads as a ship, not a speck
      const sc = ship.group.scale.x + ((mode === 'orbit' ? 2.5 : 1) - ship.group.scale.x) * Math.min(1, dt * 3);
      ship.group.scale.setScalar(sc);
      ship.update(dt, t);

      if ((discT += dt) > 0.1 && mode !== 'orbit') { discT = 0; discover(); }
      if ((targetT += dt) > 0.15) { targetT = 0; target = mode === 'orbit' ? -1 : mode === 'auto' ? autoTarget : findTarget(); }

      if (camFly) {
        camFly.t = Math.min(1, camFly.t + dt / FLY_S);
        const k = ease(camFly.t);
        camera.position.lerpVectors(camFly.fromPos, camFly.toPos, k);
        controls.target.lerpVectors(camFly.fromTarget, camFly.toTarget, k);
        camera.lookAt(controls.target);
        if (camFly.t >= 1) { const done = camFly.done; camFly = null; done(); }
      } else if (mode !== 'orbit') {
        // chase camera: behind and a little above, smoothed; widen the view at turbo speed
        const q = ship.quaternion;
        const back = camera.aspect < 1 ? 1.9 : 1; // portrait screens are narrow: sit further back
        desired.set(0, 0.09 * back, 0.38 * back).applyQuaternion(q).add(ship.position);
        camera.position.lerp(desired, 1 - Math.exp(-dt * (7 + Math.abs(ship.speed) * 1.5))); // stiffer at speed so the ship stays in view
        look.copy(ship.forward(tmp)).multiplyScalar(0.8).add(ship.position);
        up.set(0, 1, 0).applyQuaternion(q);
        camera.up.lerp(up, 1 - Math.exp(-dt * 5));
        camera.lookAt(look);
        controls.target.copy(look);
        const fov = 55 + Math.min(20, Math.max(0, ship.speed - CRUISE) * 0.8);
        if (Math.abs(camera.fov - fov) > 0.1) { camera.fov += (fov - camera.fov) * Math.min(1, dt * 3); camera.updateProjectionMatrix(); }
      }
      if (mode === 'orbit') camera.up.set(0, 1, 0);

      fx.update(dt, ship.speed);
      hud(mode, ship.speed, target, ship.energy);
    },
  };
}
