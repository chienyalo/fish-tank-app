import * as T from './three.module.js';
import { clamp } from './biology.js';

const SHRIMP_SPECIES = ['gold', 'blueShrimp', 'crystal'];

function createDefaultRandom(initialSeed = 223) {
  let seed = initialSeed >>> 0;
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

export function createShrimps(options = {}) {
  const {
    root,
    tankEnvironment,
    random: customRandom,
    onEat = () => {},
  } = options;

  if (!root) throw new Error('createShrimps requires a Three.js root Object3D');
  if (!tankEnvironment) throw new Error('createShrimps requires a tankEnvironment');

  const rand = typeof customRandom === 'function' ? customRandom : createDefaultRandom();
  const rng = (a, b) => a + (b - a) * rand();
  const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
  const mat = (color, extra = {}) => new T.MeshStandardMaterial({ color, roughness: 0.75, ...extra });

  const pupil = mat(0x06100e, { roughness: 0.12 });
  const shrimpShells = [
    mat(0xe7b42e, { roughness: 0.35 }),
    mat(0x0876d9, { roughness: 0.3 }),
    mat(0xd6212f, { roughness: 0.4 }),
  ];
  const shrimpWhite = mat(0xf4eee0);
  const shrimpGold = mat(0xffe87c);

  const shrimps = [];
  for (let i = 0; i < 12; i++) {
    const kind = Math.floor(i / 4);
    const g = new T.Group();
    const legs = [];
    const antennae = [];
    const shell = shrimpShells[kind];
    for (let j = 0; j < 7; j++) {
      const segment = new T.Mesh(new T.SphereGeometry(1, 10, 7), kind === 2 && j % 3 === 1 ? shrimpWhite : shell);
      segment.position.set(0.1 - j * 0.043, 0.075 - Math.max(0, j - 2) * 0.007, 0);
      segment.scale.set(j === 0 ? 0.085 : 0.033, 0.047 - j * 0.003, 0.039 - j * 0.003);
      g.add(segment);
      if (kind === 0) {
        const stripe = new T.Mesh(new T.SphereGeometry(1, 8, 5), shrimpGold);
        stripe.position.copy(segment.position);
        stripe.position.y += 0.04 - j * 0.003;
        stripe.scale.set(0.034, 0.005, 0.011);
        g.add(stripe);
      }
    }
    for (const side of [-1, 1]) {
      const eye = new T.Mesh(new T.SphereGeometry(0.009, 8, 6), pupil);
      eye.position.set(0.16, 0.092, side * 0.029);
      g.add(eye);
      for (let j = 0; j < 5; j++) {
        const geo = new T.BufferGeometry().setFromPoints([
          V(0, 0, 0),
          V(-0.018, -0.025, side * 0.035),
          V(0.016, -0.06, side * 0.055),
        ]);
        const leg = new T.Line(geo, new T.LineBasicMaterial({ color: kind === 1 ? 0x54a5ed : 0xd5bd8b }));
        leg.position.set(0.1 - j * 0.035, 0.066, side * 0.026);
        g.add(leg);
        legs.push(leg);
      }
      const curve = new T.QuadraticBezierCurve3(
        V(0.14, 0.08, side * 0.022),
        V(0.28, 0.1, side * 0.08),
        V(0.39, 0.075, side * 0.12)
      );
      const antenna = new T.Line(
        new T.BufferGeometry().setFromPoints(curve.getPoints(12)),
        new T.LineBasicMaterial({ color: kind === 1 ? 0x75bfff : 0xe2cfac })
      );
      g.add(antenna);
      antennae.push(antenna);
      const fan = new T.Mesh(new T.SphereGeometry(1, 8, 5), kind === 2 ? shrimpWhite : shell);
      fan.position.set(-0.19, 0.039, side * 0.023);
      fan.scale.set(0.047, 0.009, 0.028);
      fan.rotation.y = side * 0.4;
      g.add(fan);
    }
    g.scale.setScalar(rng(0.85, 1.1));
    g.position.set(-4.2 + rand() * 8.4, 0, 1.45 + rand() * 0.67);
    root.add(g);
    shrimps.push({
      g,
      kind,
      legs,
      antennae,
      heading: rng(-Math.PI, Math.PI),
      turnAt: 0,
      restUntil: rng(1, 4),
      speed: rng(0.035, 0.065),
      phase: rng(0, 6.28),
      avoidUntil: 0,
      desiredHeading: null,
      eaten: 0,
    });
  }
  for (const [i, s] of shrimps.entries()) {
    const p = tankEnvironment.findSafeBottomPosition(
      { x: s.g.position.x, z: i % 2 ? 1.95 : s.g.position.z },
      shrimps.slice(0, i).map(o => o.g.position)
    );
    s.g.position.set(p.x, tankEnvironment.getGroundY(p.x, p.z) + 0.012, p.z);
  }

  function clearRouteForFeed(feed) {
    for (const s of shrimps) {
      if (s.routeFood === feed) {
        s.routeFood = null;
        s.route = [];
        s.routeIdx = 0;
      }
    }
  }

  function setSpeciesVisibility(isSpeciesSelected) {
    for (const s of shrimps) {
      s.g.visible = Boolean(isSpeciesSelected(SHRIMP_SPECIES[s.kind]));
    }
  }

  function step(dt, { time = 0, scare = null } = {}) {
    for (const s of shrimps) {
      if (!s.g.visible) continue;
      const p = s.g.position;
      if (s.jump) {
        s.jump.age += dt;
        const t = Math.min(1, s.jump.age / 0.65);
        p.x = s.jump.x + s.jump.dx * t;
        p.z = s.jump.z + s.jump.dz * t;
        p.y = tankEnvironment.getGroundY(p.x, p.z) + 0.012 + Math.sin(t * Math.PI) * 0.28;
        s.g.rotation.z = -Math.sin(t * Math.PI) * 0.35;
        s.g.children.slice(1, 7).forEach((m, i) => (m.rotation.z = Math.sin(t * Math.PI) * (i + 1) * 0.07));
        if (t === 1) {
          s.jump = null;
          s.route = null;
          s.restUntil = time + 1.2;
          s.g.rotation.z = 0;
          s.g.children.slice(1, 7).forEach(m => (m.rotation.z = 0));
        }
        continue;
      }
      if (
        time > (s.scareUntil || 0) &&
        scare &&
        scare.strength > 0.25 &&
        scare.p &&
        (scare.global || Math.hypot(p.x - scare.p.x, p.z - scare.p.z) < 2.1)
      ) {
        const dx = -Math.cos(s.heading) * 0.45;
        const dz = Math.sin(s.heading) * 0.45;
        let clear = true;
        for (let k = 1; k <= 12; k++) {
          if (
            tankEnvironment.isBottomBlocked(p.x + (dx * k) / 12, p.z + (dz * k) / 12) ||
            Math.abs(p.x + (dx * k) / 12) > 4.5 ||
            Math.abs(p.z + (dz * k) / 12) > 2.1
          ) {
            clear = false;
          }
        }
        s.scareUntil = time + 3 + rand() * 3;
        if (clear) {
          s.jump = { x: p.x, z: p.z, dx, dz, age: 0 };
          continue;
        }
        s.route = null;
        s.restUntil = time + 0.4;
      }
      if (tankEnvironment.isBottomBlocked(p.x, p.z)) {
        const safe = tankEnvironment.findSafeBottomPosition(
          p,
          shrimps.filter(o => o !== s && o.g.visible).map(o => o.g.position)
        );
        p.x = safe.x;
        p.z = safe.z;
        s.route = null;
      }
      let target = null;
      let best = 1.5;
      for (const food of tankEnvironment.getEdibleFeed({ settled: true })) {
        const d = p.distanceTo(food.m.position);
        if (d < best) {
          best = d;
          target = food;
        }
      }
      if (!s.route || (s.route.length === 0 && time > (s.routeAt || 0)) || (target !== s.routeFood && !s.escaping)) {
        const goal = target ? target.m.position : { x: rng(-4.3, 4.3), z: rng(-1.95, 2.05) };
        s.route = tankEnvironment.planBottomRoute(p, goal);
        s.routeAt = time + rng(5, 9);
        s.routeFood = target;
        s.escaping = Boolean(s.route.escape);
        if (!target && rand() < 0.25) s.restUntil = time + rng(0.6, 1.6);
      }
      while (s.route.length && Math.hypot(p.x - s.route[0].x, p.z - s.route[0].z) < 0.055) {
        s.route.shift();
        s.escaping = false;
      }
      if (!s.watchP) {
        s.watchP = p.clone();
        s.watchAt = time;
      }
      if (time - s.watchAt > 12) {
        if (Math.hypot(p.x - s.watchP.x, p.z - s.watchP.z) < 0.06) {
          s.route = tankEnvironment.planBottomRoute(p, { x: 0, z: 1.9 });
          s.escaping = Boolean(s.route.escape);
          s.routeFood = null;
          s.restUntil = 0;
          s.routeAt = time + 2;
        }
        s.watchP.copy(p);
        s.watchAt = time;
      }
      while (s.route.length && Math.hypot(p.x - s.route[0].x, p.z - s.route[0].z) < 0.055) s.route.shift();
      let walking = s.route.length > 0 && (Boolean(target) || time > s.restUntil);
      if (walking) {
        const qPt = s.route[0];
        let dx = qPt.x - p.x;
        let dz = qPt.z - p.z;
        const length = Math.hypot(dx, dz);
        dx /= length;
        dz /= length;
        const crowded = shrimps.some(
          other => other !== s && other.g.visible && Math.hypot(p.x - other.g.position.x, p.z - other.g.position.z) < 0.24
        );
        const desired = Math.atan2(-dz, dx);
        const angle = Math.atan2(Math.sin(desired - s.heading), Math.cos(desired - s.heading));
        s.heading += clamp(angle, -dt * 0.9, dt * 0.9);
        if (Math.abs(angle) <= dt * 0.9) s.heading = desired;
        const remaining = Math.atan2(Math.sin(desired - s.heading), Math.cos(desired - s.heading));
        const move =
          Math.abs(remaining) > 0.025
            ? 0
            : Math.min(length, s.speed * dt * (crowded ? 0.72 : 1) * Math.max(0, Math.cos(remaining)));
        const x = clamp(p.x + Math.cos(s.heading) * move, -4.6, 4.6);
        const z = clamp(p.z - Math.sin(s.heading) * move, -2.17, 2.17);
        if (!tankEnvironment.isBottomBlocked(x, z)) {
          p.x = x;
          p.z = z;
          s.blockedFor = 0;
        } else if (move > 0) {
          s.blockedFor = (s.blockedFor || 0) + dt;
          if (s.blockedFor > 1) {
            s.route = null;
            s.blockedFor = 0;
          }
        }
        walking = move > 0 && !tankEnvironment.isBottomBlocked(x, z);
        if (!s.progressAt) {
          s.progressAt = time;
          s.progressP = p.clone();
        }
        if (time - s.progressAt > 5) {
          if (p.distanceTo(s.progressP) < 0.025 && Math.abs(remaining) < 0.28) {
            s.route = null;
            s.routeFood = null;
            s.restUntil = 0;
          }
          s.progressP.copy(p);
          s.progressAt = time;
        }
      }
      p.y = tankEnvironment.getGroundY(p.x, p.z) + 0.012;
      s.g.rotation.y = s.heading;
      const slope =
        (tankEnvironment.getGroundY(p.x + 0.03 * Math.cos(s.heading), p.z - 0.03 * Math.sin(s.heading)) -
          tankEnvironment.getGroundY(p.x - 0.03 * Math.cos(s.heading), p.z + 0.03 * Math.sin(s.heading))) /
        0.06;
      s.g.rotation.z = Math.atan(slope);
      s.phase += dt * (walking ? 10 : 3);
      s.legs.forEach((leg, i) => (leg.rotation.y = Math.sin(s.phase + i * 1.5) * (walking ? 0.28 : 0.1)));
      s.antennae.forEach((a, i) => (a.rotation.y = Math.sin(time * 1.4 + s.phase * 0.1 + i) * 0.08));
      if (target && best < 0.18 && tankEnvironment.consumeFeed(target)) {
        s.eaten++;
        s.restUntil = time + 2;
        s.routeAt = 0;
        onEat();
      }
    }
  }

  function placeForTest(index, config = {}) {
    const s = shrimps[index];
    if (!s) throw new RangeError(`Invalid shrimp index: ${index}`);
    if (config.x !== undefined) s.g.position.x = config.x;
    if (config.y !== undefined) s.g.position.y = config.y;
    if (config.z !== undefined) s.g.position.z = config.z;
    if (config.heading !== undefined) s.heading = config.heading;
    if ('route' in config) s.route = config.route ? config.route.map(pt => ({ x: pt.x, z: pt.z })) : null;
    if (config.routeAt !== undefined) s.routeAt = config.routeAt;
    if ('routeFood' in config) s.routeFood = config.routeFood;
    if (config.restUntil !== undefined) s.restUntil = config.restUntil;
    if (config.scareUntil !== undefined) s.scareUntil = config.scareUntil;
    if (config.desiredHeading !== undefined) s.desiredHeading = config.desiredHeading;
    if (config.avoidUntil !== undefined) s.avoidUntil = config.avoidUntil;
    if (config.turnAt !== undefined) s.turnAt = config.turnAt;
    if (config.clearWatch) s.watchP = null;
    if (config.clearJump) s.jump = null;
  }

  function getSnapshot() {
    return shrimps.map((s, index) => ({
      index,
      kind: s.kind,
      visible: s.g.visible,
      position: { x: s.g.position.x, y: s.g.position.y, z: s.g.position.z },
      heading: s.heading,
      eaten: s.eaten,
      jumping: Boolean(s.jump),
      escaping: Boolean(s.escaping),
      routeLength: s.route ? s.route.length : 0,
    }));
  }

  function getVisibleCount() {
    return shrimps.filter(s => s.g.visible).length;
  }

  return {
    clearRouteForFeed,
    setSpeciesVisibility,
    step,
    placeForTest,
    getSnapshot,
    getVisibleCount,
  };
}
