import * as THREE from 'three';

export const CRUISE = 3; // units/s
export const TURBO = 32; // crossing the universe takes a few seconds
const TRAIL = 70;

// A small procedural ship (no downloaded model) with arcade flight: forward is -Z.
export function createShip(scene) {
  scene.add(new THREE.HemisphereLight(0x9fc4ff, 0x20102e, 1.3));
  const sun = new THREE.DirectionalLight(0xffffff, 2.2);
  sun.position.set(1, 2, 1.5);
  scene.add(sun);

  const hull = new THREE.MeshStandardMaterial({ color: 0xc9d2de, metalness: 0.75, roughness: 0.32 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x2a3140, metalness: 0.6, roughness: 0.5 });
  const accent = new THREE.MeshStandardMaterial({ color: 0xff2bd6, emissive: 0x80106a, metalness: 0.4, roughness: 0.4 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x5fd4ff, emissive: 0x0b3a52, metalness: 0.3, roughness: 0.08 });

  const model = new THREE.Group();
  // fuselage: a lathe profile turned to point the nose down -Z
  const profile = [[0, -0.085], [0.016, -0.075], [0.024, -0.03], [0.026, 0.03], [0.02, 0.07], [0.012, 0.085], [0, 0.086]].map(([x, y]) => new THREE.Vector2(x, y));
  const body = new THREE.Mesh(new THREE.LatheGeometry(profile, 24).rotateX(Math.PI / 2), hull);
  model.add(body);

  const wingShape = new THREE.Shape([[0, 0.035], [0.125, -0.045], [0.118, -0.062], [0.03, -0.05], [-0.03, -0.05], [-0.118, -0.062], [-0.125, -0.045]].map(([x, y]) => new THREE.Vector2(x, y)));
  const wings = new THREE.Mesh(new THREE.ExtrudeGeometry(wingShape, { depth: 0.005, bevelEnabled: false }).rotateX(-Math.PI / 2).translate(0, -0.006, 0.02), hull);
  model.add(wings);
  for (const s of [-1, 1]) { // magenta wing stripes and tip fins
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.002, 0.008), accent);
    stripe.position.set(s * 0.07, -0.002, 0.04);
    stripe.rotation.y = s * -0.55;
    model.add(stripe);
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.003, 0.03, 0.03), dark);
    fin.position.set(s * 0.12, 0.01, 0.075);
    model.add(fin);
  }
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.003, 0.035, 0.04), dark);
  tail.position.set(0, 0.025, 0.065);
  model.add(tail);

  const cockpit = new THREE.Mesh(new THREE.SphereGeometry(0.014, 20, 14), glass);
  cockpit.scale.set(1, 0.75, 2.4);
  cockpit.position.set(0, 0.016, -0.028);
  model.add(cockpit);

  const flameMat = new THREE.SpriteMaterial({ map: glowTexture(), color: 0x55e8ff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  const flames = [-1, 1].map((s) => {
    const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.011, 0.03, 16).rotateX(Math.PI / 2), dark);
    nozzle.position.set(s * 0.022, 0, 0.078);
    model.add(nozzle);
    const f = new THREE.Sprite(flameMat);
    f.position.set(s * 0.022, 0, 0.1);
    model.add(f);
    return f;
  });
  // blinking navigation lights: red port, green starboard
  const navs = [[-0.125, 0xff3030], [0.125, 0x30ff60]].map(([x, c]) => {
    const l = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: c, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    l.position.set(x, 0, -0.05);
    l.scale.setScalar(0.03);
    model.add(l);
    return l;
  });

  const group = new THREE.Group();
  group.add(model);
  scene.add(group);

  // engine trail: a ring buffer of past positions drawn as fading points
  const trailPos = new Float32Array(TRAIL * 3), trailAge = new Float32Array(TRAIL);
  const trailGeo = new THREE.BufferGeometry();
  trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPos, 3));
  trailGeo.setAttribute('aAge', new THREE.BufferAttribute(trailAge, 1));
  const trail = new THREE.Points(trailGeo, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      attribute float aAge; varying float vA;
      void main() { vA = 1.0 - aAge; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = clamp(18.0 * vA / -mv.z, 0.0, 24.0); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: /* glsl */ `
      varying float vA;
      void main() { float d = length(gl_PointCoord - 0.5) * 2.0; float a = exp(-d * d * 4.0) * vA * 0.6; if (a < 0.01) discard; gl_FragColor = vec4(0.35, 0.9, 1.0, a); }`,
  }));
  trail.frustumCulled = false;
  scene.add(trail);
  trailAge.fill(1);
  let trailHead = 0, trailT = 0;

  const forward = new THREE.Vector3(), q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ');
  let speed = 0, roll = 0, energy = 1;
  const velocity = new THREE.Vector3(); // lags behind the heading, so turns drift a little
  const turn = { yaw: 0, pitch: 0 }; // smoothed turn rates: rotation eases in and out
  const worldUp = new THREE.Vector3(0, 1, 0), shipUp = new THREE.Vector3(), level = new THREE.Vector3(), m4 = new THREE.Matrix4();
  const ship = {
    group,
    get position() { return group.position; },
    get quaternion() { return group.quaternion; },
    get speed() { return speed; },
    set speed(v) { speed = v; if (!v) velocity.set(0, 0, 0); },
    get energy() { return energy; }, // turbo fuel 0..1
    // leave with this speed along the current heading (e.g. breaking out of an orbit), no lag
    launch(v) { speed = v; velocity.copy(ship.forward(forward)).multiplyScalar(v); turn.yaw = turn.pitch = 0; },
    // place the ship heading along `dir` with `up` as its roof (orbits)
    pose(position, dir, up, blend = 1) {
      group.position.lerp(position, blend);
      q.setFromRotationMatrix(m4.lookAt(new THREE.Vector3(), dir, up));
      group.quaternion.slerp(q, blend);
      model.rotation.z *= 0.9;
    },
    forward: (v = new THREE.Vector3()) => v.set(0, 0, -1).applyQuaternion(group.quaternion),
    // input: { thrust, brake, yaw, pitch, lift, turbo } with yaw/pitch/lift in -1..1; rotations are local, so any direction in 3D is reachable
    fly(dt, input) {
      const ease = 1 - Math.exp(-dt * 6);
      turn.yaw += (input.yaw * 1.7 - turn.yaw) * ease;
      turn.pitch += (input.pitch * 1.3 - turn.pitch) * ease;
      e.set(turn.pitch * dt, turn.yaw * dt, 0);
      group.quaternion.multiply(q.setFromEuler(e)).normalize();
      // auto-level: when not pitching, roll gently back so "up" is the universe's up (never stuck upside down)
      const f = ship.forward(forward);
      if (Math.abs(input.pitch) < 0.2 && Math.abs(f.dot(worldUp)) < 0.95) {
        shipUp.set(0, 1, 0).applyQuaternion(group.quaternion);
        level.copy(worldUp).addScaledVector(f, -f.dot(worldUp)).normalize();
        const a = Math.atan2(shipUp.clone().cross(level).dot(f), shipUp.dot(level));
        group.rotateZ(-a * Math.min(1, dt * 1.2));
      }
      const turbo = input.turbo && energy > 0;
      const max = turbo ? TURBO : CRUISE;
      if (input.thrust) speed = speed > max ? Math.max(max, speed - 25 * dt) : Math.min(max, speed + (turbo ? 30 : 3) * dt);
      else if (input.brake) speed = Math.max(-0.8, speed - 6 * dt);
      else if (speed > max) speed = Math.max(max, speed - 25 * dt); // leaving turbo slows you back to cruise
      energy = Math.max(0, Math.min(1, energy + (turbo && input.thrust ? -0.22 : 0.1) * dt));
      roll += (-input.yaw * 0.6 - roll) * Math.min(1, dt * 5); // bank into turns
      model.rotation.z = roll;
      // velocity eases towards the heading: grippy at cruise, slidier at turbo
      velocity.lerp(ship.forward(forward).multiplyScalar(speed), 1 - Math.exp(-dt * (speed > CRUISE + 1 ? 1.6 : 4)));
      group.position.addScaledVector(velocity, dt);
      if (input.lift) group.position.addScaledVector(forward.set(0, 1, 0).applyQuaternion(group.quaternion), input.lift * 1.5 * dt);
    },
    // steer smoothly towards a point (autopilot); returns the distance left
    steerTo(dt, target, cruise) {
      const to = target.clone().sub(group.position);
      const dist = to.length();
      q.setFromUnitVectors(new THREE.Vector3(0, 0, -1), to.normalize());
      group.quaternion.slerp(q, Math.min(1, dt * 2.5));
      speed += (cruise - speed) * Math.min(1, dt * 1.5);
      velocity.copy(ship.forward(forward)).multiplyScalar(speed);
      group.position.addScaledVector(velocity, dt);
      model.rotation.z *= 0.9;
      return dist;
    },
    update(dt, t) {
      const thrust = Math.min(1, Math.abs(speed) / CRUISE);
      const boost = speed > CRUISE + 1 ? 1.4 : 1;
      flames.forEach((f) => f.scale.setScalar((0.02 + 0.03 * thrust) * boost * (0.9 + Math.random() * 0.2)));
      navs.forEach((l, k) => { l.material.opacity = Math.sin(t * 4 + k * Math.PI) > 0.6 ? 1 : 0.15; });
      // trail
      for (let k = 0; k < TRAIL; k++) trailAge[k] = Math.min(1, trailAge[k] + dt * 1.2);
      if ((trailT += dt) > 0.025 && group.visible && Math.abs(speed) > 0.2) {
        trailT = 0;
        const back = ship.forward(forward).multiplyScalar(-0.1).add(group.position);
        back.toArray(trailPos, trailHead * 3);
        trailAge[trailHead] = 0;
        trailHead = (trailHead + 1) % TRAIL;
        trailGeo.attributes.position.needsUpdate = true;
      }
      trailGeo.attributes.aAge.needsUpdate = true;
    },
  };
  return ship;
}

let glowTex;
function glowTexture() {
  if (glowTex) return glowTex;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, 'rgba(255,255,255,1)');
  r.addColorStop(0.3, 'rgba(255,255,255,0.5)');
  r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, 64, 64);
  return (glowTex = new THREE.CanvasTexture(c));
}
