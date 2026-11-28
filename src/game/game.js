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

  function moveCamera(toPos, toTarget, done) {
    camFly = { t: 0, fromPos: camera.position.clone(), fromTarget: controls.target.clone(), toPos, toTarget, done };
  }

  function enterOrbit(i) {
    mode = 'orbit';
    orbitIdx = i;
    autoTarget = -1;
    ship.speed = 0;
    ship.group.visible = false;
    if (discovery.mark(i)) found(i);
    const star = network.position(i);
    orbitDist = network.focusDistance(i);
    controls.target.copy(ship.position.clone().add(ship.forward(tmp).multiplyScalar(2)));
    moveCamera(star.clone().add(camera.position.clone().sub(star).normalize().multiplyScalar(orbitDist)), star, () => {
      controls.enabled = true;
      controls.autoRotate = true;
      onOrbit(i);
    });
  }

  function leaveOrbit() {
    if (mode !== 'orbit') return;
    onLeaveOrbit(orbitIdx);
    const star = network.position(orbitIdx);
    // take off from where the camera is, nose pointing away from the star
    const away = camera.position.clone().sub(star).normalize();
    ship.position.copy(star).addScaledVector(away, Math.max(orbitDist * 1.2, 1));
    ship.group.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, -1), away);
    ship.speed = CRUISE * 0.4;
    ship.group.visible = true;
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
    if (target >= 0 && network.position(target, tmp).distanceTo(ship.position) < 6) autopilot(target);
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
        const stop = network.focusDistance(autoTarget) * 1.6;
        const dist = goal.distanceTo(ship.position);
        const left = ship.steerTo(dt, goal, Math.min(32, Math.max(0.6, (dist - stop) * 1.2)));
        if (left < stop) enterOrbit(autoTarget);
      }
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
