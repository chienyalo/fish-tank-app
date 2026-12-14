import * as T from './three.module.js';
import {
  swimmingFrequency,
  bodyWave,
  feedingProbability,
  clamp,
} from './biology.js';

const TETRA_SPECIES = [
  { id: 'lampeye', name: '女王藍眼燈', body: 0xc8d4c6, fin: 0xd4d9b2, scale: [0.57, 0.72], depth: 0.92, layer: 3.42, school: 0.3, cruise: 0.25 },
  { id: 'neon', name: '霓虹燈', body: 0xffffff, fin: 0xb0c9be, scale: [0.56, 0.68], depth: 1.04, layer: 2.25, school: 0.5, cruise: 0.28 },
  { id: 'redtail', name: '錫蘭紅尾燈', body: 0xeee6c7, fin: 0xf32720, scale: [0.68, 0.8], depth: 0.9, layer: 2.85, school: 0.1, cruise: 0.32 },
  { id: 'cardinal', name: '紅蓮燈', body: 0xffffff, fin: 0xd3e3df, scale: [0.72, 0.9], depth: 1.06, layer: 2.45, school: 0.55, cruise: 0.29 },
];

function createDefaultRandom(initialSeed = 223) {
  let seed = initialSeed >>> 0;
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function createHeadlessCanvas(width = 64, height = 64) {
  const noop = () => {};
  const ctx = {
    fillStyle: '',
    strokeStyle: '',
    fillRect: noop,
    clearRect: noop,
    beginPath: noop,
    moveTo: noop,
    lineTo: noop,
    stroke: noop,
    fill: noop,
  };
  return {
    width,
    height,
    getContext: () => ctx,
  };
}

export function createTetras(options = {}) {
  const {
    root,
    tankEnvironment,
    random: customRandom,
    createCanvas: customCreateCanvas,
    waterY: defaultWaterY = 4.97,
    onEat = () => {},
    onFeedClear = () => {},
  } = options;

  if (!root) throw new Error('createTetras requires a Three.js root Object3D');
  if (!tankEnvironment) throw new Error('createTetras requires a tankEnvironment');

  const rand = typeof customRandom === 'function' ? customRandom : createDefaultRandom();
  const rng = (a, b) => a + (b - a) * rand();
  const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
  const mat = (color, extra = {}) => new T.MeshStandardMaterial({ color, roughness: 0.75, ...extra });

  const makeCanvas = typeof customCreateCanvas === 'function'
    ? (width, height) => {
        const canvas = customCreateCanvas(width, height);
        canvas.width = width;
        canvas.height = height;
        return canvas;
      }
    : createHeadlessCanvas;

  function bodyTexture(sp) {
    const el = makeCanvas(256, 128);
    const g = el.getContext('2d');
    for (let y = 0; y < 128; y++) {
      for (let x = 0; x < 256; x++) {
        const side = Math.abs(Math.sin((y / 128) * Math.PI * 2));
        const light = 40 + side * 34 + Math.sin((y / 128) * Math.PI * 2) * 6;
        g.fillStyle = `hsl(${sp === 2 ? 52 : 155},${sp === 2 ? 17 : 8}%,${light + rng(-2.5, 2.5)}%)`;
        g.fillRect(x, y, 1, 1);
      }
    }
    for (const y of [32, 96]) {
      if (sp === 1 || sp === 3) {
        g.fillStyle = '#00bfff';
        g.fillRect(0, y - 4, 244, 6);
        g.fillStyle = '#f01632';
        g.fillRect(0, y + 2, sp === 3 ? 238 : 116, 11);
      }
      if (sp === 2) {
        g.fillStyle = '#283733';
        g.fillRect(8, y + 1, 240, 7);
        g.fillStyle = '#b3e5ef';
        g.fillRect(4, y - 2, 245, 3);
        g.fillStyle = '#17201d';
        g.fillRect(7, y - 3, 14, 13);
      }
    }
    for (let x = 15; x < 230; x += 6) {
      for (let y = 7; y < 124; y += 6) {
        g.fillStyle = 'rgba(238,251,229,.11)';
        g.fillRect(x + (y % 12 ? 2 : 0), y, 3, 1);
      }
    }
    const tex = new T.CanvasTexture(el);
    tex.colorSpace = T.SRGBColorSpace;
    tex.magFilter = T.LinearFilter;
    return tex;
  }

  const bodyMaterials = TETRA_SPECIES.map((sp, i) => {
    const map = bodyTexture(i);
    return mat(sp.body, {
      map,
      metalness: 0.18,
      roughness: 0.32,
      emissive: 0xffffff,
      emissiveMap: map,
      emissiveIntensity: 0.13,
    });
  });

  function finTexture() {
    const el = makeCanvas(64, 64);
    const g = el.getContext('2d');
    g.fillStyle = 'rgba(229,232,204,.18)';
    g.fillRect(0, 0, 64, 64);
    for (let x = 2; x < 64; x += 5) {
      g.fillStyle = 'rgba(222,229,202,.42)';
      g.fillRect(x, 0, 1, 64);
    }
    const tex = new T.CanvasTexture(el);
    tex.colorSpace = T.SRGBColorSpace;
    return tex;
  }

  const finMap = finTexture();
  const finMaterials = TETRA_SPECIES.map((sp, i) =>
    mat(sp.fin, {
      map: finMap,
      transparent: true,
      opacity: i === 2 ? 0.76 : 0.55,
      side: T.DoubleSide,
      depthWrite: false,
      roughness: 0.6,
    })
  );

  const eyeOuter = mat(0xb5bda3, { metalness: 0.5, roughness: 0.2 });
  const irisBlue = mat(0x00bfff, { metalness: 0.5, roughness: 0.12, emissive: 0x006db0, emissiveIntensity: 0.4 });
  const pupil = mat(0x06100e, { roughness: 0.12 });

  function fin(points, m) {
    const shape = new T.Shape();
    points.forEach((p, i) => (i ? shape.lineTo(...p) : shape.moveTo(...p)));
    shape.closePath();
    const geo = new T.ShapeGeometry(shape);
    const uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) + 0.4) / 0.8, (uv.getY(i) + 0.2) / 0.4);
    return new T.Mesh(geo, m);
  }

  const fishes = [];
  function makeFish(i) {
    const spIndex = i < 12 ? 0 : i < 18 ? 1 : i < 24 ? 2 : 3;
    const sp = TETRA_SPECIES[spIndex];
    const g = new T.Group();
    const blue = spIndex === 0;
    const redtail = spIndex === 2;
    const controls = [
      [-0.24, 0.013, 0.009],
      [-0.19, 0.021, 0.014],
      [-0.12, 0.041, 0.026],
      [-0.025, 0.061 * sp.depth, 0.037],
      [0.07, 0.061 * sp.depth, 0.038],
      [0.155, 0.047, 0.03],
      [0.208, 0.03, 0.024],
      [0.245, 0.008, 0.009],
    ];
    const curves = new T.CatmullRomCurve3(controls.map(c => V(...c)));
    const pos = [];
    const uv = [];
    const indices = [];
    const rings = 20;
    const segments = 40;
    for (let j = 0; j <= segments; j++) {
      const section = curves.getPoint(j / segments);
      for (let k = 0; k <= rings; k++) {
        const theta = (k / rings) * Math.PI * 2;
        pos.push(section.x, Math.cos(theta) * section.y - 0.003, Math.sin(theta) * section.z);
        uv.push(j / segments, k / rings);
      }
    }
    for (let j = 0; j < segments; j++) {
      for (let k = 0; k < rings; k++) {
        const n = j * (rings + 1) + k;
        indices.push(n, n + 1, n + rings + 1, n + 1, n + rings + 2, n + rings + 1);
      }
    }
    const bodyGeo = new T.BufferGeometry();
    bodyGeo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    bodyGeo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    bodyGeo.setIndex(indices);
    bodyGeo.computeVertexNormals();
    const restNormals = new Float32Array(bodyGeo.attributes.normal.array);
    const body = new T.Mesh(bodyGeo, bodyMaterials[spIndex]);
    body.castShadow = true;
    g.add(body);
    const rest = new Float32Array(pos);

    const tail = new T.Group();
    tail.position.x = -0.23;
    g.add(tail);
    tail.add(
      fin(
        redtail
          ? [[0, 0.013], [-0.145, 0.08], [-0.1, 0], [-0.145, -0.08], [0, -0.013]]
          : [[0, 0.012], [-0.12, 0.063], [-0.15, 0.042], [-0.155, 0], [-0.15, -0.042], [-0.12, -0.063], [0, -0.012]],
        finMaterials[spIndex]
      )
    );
    const dorsal = fin([[-0.04, 0.052], [-0.095, 0.116], [-0.16, 0.095], [-0.17, 0.028]], finMaterials[spIndex]);
    g.add(dorsal);
    const anal = fin([[0.035, -0.054], [-0.06, -0.097], [-0.16, -0.067], [-0.18, -0.026]], finMaterials[spIndex]);
    g.add(anal);
    const mouth = new T.Mesh(new T.TorusGeometry(0.008, 0.0015, 4, 12), pupil);
    mouth.rotation.y = Math.PI / 2;
    mouth.position.set(0.245, 0.002, 0);
    g.add(mouth);

    const pectorals = [];
    for (const side of [-1, 1]) {
      const eye = new T.Mesh(new T.SphereGeometry(0.0205, 14, 10), eyeOuter);
      eye.position.set(0.174, 0.014, side * 0.029);
      eye.scale.z = 0.4;
      g.add(eye);
      const iris = new T.Mesh(new T.SphereGeometry(0.0165, 14, 10), blue ? irisBlue : eyeOuter);
      iris.position.set(0.176, 0.019, side * 0.037);
      iris.scale.set(1, blue ? 0.62 : 1, 0.3);
      g.add(iris);
      const dot = new T.Mesh(new T.SphereGeometry(0.0095, 12, 8), pupil);
      dot.position.set(0.179, 0.013, side * 0.041);
      dot.scale.z = 0.23;
      g.add(dot);
      const gill = fin(
        [[0.105, 0.034], [0.097, 0.006], [0.102, -0.031], [0.107, -0.026], [0.103, 0.005]],
        mat(0x7d9283, { transparent: true, opacity: 0.45, side: T.DoubleSide })
      );
      gill.position.z = side * 0.032;
      g.add(gill);
      const wing = fin([[0, 0], [-0.07, 0.012], [-0.08, -0.028], [-0.02, -0.037]], finMaterials[spIndex]);
      wing.position.set(0.08, -0.02, side * 0.033);
      g.add(wing);
      pectorals.push(wing);
    }

    const p = V(rng(-3.9, 3.8), sp.layer + rng(-0.35, 0.35), rng(-1.6, 1.8));
    g.position.copy(p);
    g.scale.setScalar(rng(...sp.scale));
    root.add(g);
    const hunger = rng(0.12, 0.95);
    const boldness = rng(0.15, 0.95);
    fishes.push({
      id: fishes.length,
      g,
      p,
      body,
      bodyGeo,
      rest,
      restNormals,
      mouth,
      tail,
      dorsal,
      anal,
      pectorals,
      spIndex,
      sp,
      blue,
      redtail,
      phase: rand() * Math.PI * 2,
      length: 0.635 * g.scale.x,
      v: V(rng(-1, 1), rng(-0.08, 0.08), rng(-0.6, 0.6)).normalize().multiplyScalar(sp.cruise),
      hunger,
      boldness,
      stress: 0,
      target: null,
      decisionAt: rng(0.3, 2),
      cooldown: 0,
      eaten: 0,
      state: 'cruise',
      wander: V(rng(-4, 4), sp.layer, rng(-1.7, 1.7)),
      wanderAt: rng(3, 9),
      mealInterest: 0,
      restUntil: 0,
      seenMeal: -1,
    });
  }
  for (let i = 0; i < 30; i++) if (i < 12 || i >= 18) makeFish(i);

  const axis = V(1, 0, 0);
  const q = new T.Quaternion();
  const force = V();
  const delta = V();
  const repulsion = V();
  const align = V();
  const attraction = V();
  const direction = V();

  function getSpeciesOf(f) {
    return f.blue ? 'blue' : f.redtail ? 'redtail' : 'cardinal';
  }

  function clearTargets() {
    for (const f of fishes) {
      f.target = null;
    }
    onFeedClear();
  }

  function clearTargetForFeed(feed) {
    for (const f of fishes) {
      if (f.target === feed) f.target = null;
    }
  }

  function setSpeciesVisibility(isSpeciesSelected) {
    for (const f of fishes) {
      f.g.visible = Boolean(isSpeciesSelected(getSpeciesOf(f)));
      f.target = null;
    }
  }

  function notifyMeal(mealId, time) {
    for (const f of fishes) {
      f.mealInterest = rand();
      f.seenMeal = mealId;
      f.decisionAt = time + rng(0.3, 3.5) * (1.2 - f.boldness * 0.5);
    }
  }

  function chooseFood(f) {
    if (f.cooldown > 0 || f.hunger < 0.22 || f.stress > 0.6 || f.mealInterest > 0.35 + 0.55 * f.hunger) {
      f.target = null;
      return;
    }
    let best = null;
    let bestScore = -Infinity;
    for (const food of tankEnvironment.getEdibleFeed({ kind: 'pellet', airborne: false })) {
      if (food.m.position.y < 0.55) continue;
      const distance = f.p.distanceTo(food.m.position);
      const heading = f.v.clone().normalize().dot(food.m.position.clone().sub(f.p).normalize());
      if (distance > 3.8 || heading < -0.65) continue;
      const crowd = fishes.filter(o => o !== f && o.target === food).length;
      const probability = feedingProbability(f.hunger, f.boldness, distance, f.stress, crowd);
      const score = probability - distance * 0.015;
      if (score > bestScore) {
        best = food;
        bestScore = score;
      }
    }
    if (best && rand() < feedingProbability(f.hunger, f.boldness, f.p.distanceTo(best.m.position), f.stress, 0)) {
      f.target = best;
      f.state = 'forage';
    } else {
      f.target = null;
    }
  }

  function bendFish(f, dt, time = 0) {
    const U = f.v.length();
    const frequency = swimmingFrequency(U, f.length);
    const glide = f.state === 'rest' ? 0.16 : 1;
    f.phase += Math.PI * 2 * frequency * dt;
    const a = f.bodyGeo.attributes.position;
    const n = f.bodyGeo.attributes.normal;
    for (let first = 0; first < a.count; first += 21) {
      const x = f.rest[first * 3];
      const s = clamp((0.245 - x) / 0.635, 0, 1);
      const offset = bodyWave(s, f.phase, 0.635) * glide;
      const derivative = ((bodyWave(s + 0.001, f.phase, 0.635) - bodyWave(s - 0.001, f.phase, 0.635)) / -0.00127) * glide;
      for (let k = first; k < Math.min(first + 21, a.count); k++) {
        a.setZ(k, f.rest[k * 3 + 2] + offset);
        const nx = f.restNormals[k * 3] - derivative * f.restNormals[k * 3 + 2];
        const ny = f.restNormals[k * 3 + 1];
        const nz = f.restNormals[k * 3 + 2];
        const inv = 1 / Math.hypot(nx, ny, nz);
        n.setXYZ(k, nx * inv, ny * inv, nz * inv);
      }
    }
    a.needsUpdate = true;
    n.needsUpdate = true;
    const tailS = (0.245 + 0.23) / 0.635;
    f.tail.position.z = bodyWave(tailS, f.phase, 0.635) * glide;
    const dz = (bodyWave(tailS + 0.01, f.phase, 0.635) - bodyWave(tailS - 0.01, f.phase, 0.635)) / 0.0127;
    f.tail.rotation.y = Math.atan(dz * glide);
    f.dorsal.position.z = bodyWave(0.57, f.phase, 0.635) * glide;
    f.anal.position.z = bodyWave(0.55, f.phase, 0.635) * glide;
    f.pectorals.forEach((p, i) => (p.rotation.y = (i ? 1 : -1) * (0.6 + Math.sin(f.phase * 0.8) * 0.15)));
    f.mouth.scale.y = 1 + Math.max(0, Math.sin(time * 8 + f.phase)) * (f.cooldown > 0 ? 0.8 : 0.08);
  }

  function updateVisuals(time = 0) {
    for (const f of fishes) bendFish(f, 0, time);
  }

  function step(dt, { time = 0, scare = null, slosh = null, waterY = defaultWaterY } = {}) {
    const activeObstacles = tankEnvironment.getObstacles();
    const sloshVx = slosh ? slosh.vx : 0;
    const sloshVz = slosh ? slosh.vz : 0;

    for (const f of fishes.filter(fish => fish.g.visible)) {
      f.cooldown = Math.max(0, f.cooldown - dt);
      f.hunger = clamp(f.hunger + dt * 0.00045, 0, 1);
      f.stress = Math.max(0, f.stress - dt * 0.05);
      if (scare && scare.strength > 0.15 && scare.p && f.p.distanceTo(scare.p) < 2) {
        f.stress = Math.max(f.stress, 0.65 * (1 - f.boldness));
      }
      if (f.target && !tankEnvironment.isFeedActive(f.target)) f.target = null;
      if (time > f.decisionAt) {
        chooseFood(f);
        f.decisionAt = time + rng(1, 3.5);
      }

      force.set(0, 0, 0);
      repulsion.set(0, 0, 0);
      align.set(0, 0, 0);
      attraction.set(0, 0, 0);
      let repN = 0;
      let orientN = 0;
      let attractN = 0;

      for (const o of fishes) {
        if (o === f || !o.g.visible) continue;
        delta.copy(o.p).sub(f.p);
        const d = delta.length();
        if (d < 0.29 && d > 0.001) {
          repulsion.addScaledVector(delta, -1 / (d * d));
          repN++;
        } else if (o.spIndex === f.spIndex && d < 1.0 && f.v.dot(delta) > -0.7 * d * f.v.length()) {
          align.addScaledVector(o.v, 1 / Math.max(o.v.length(), 0.0001));
          orientN++;
        } else if (o.spIndex === f.spIndex && d < 2.2) {
          attraction.addScaledVector(delta, 1 / d);
          attractN++;
        }
      }
      if (repN) {
        force.addScaledVector(repulsion.normalize(), 0.75);
      } else {
        if (orientN) force.addScaledVector(align.normalize().multiplyScalar(f.sp.cruise).sub(f.v), f.sp.school);
        if (attractN) force.addScaledVector(attraction.normalize(), f.sp.school * 0.16);
      }

      if (f.target) {
        const mouth = V(0.245 * f.g.scale.x, 0, 0).applyQuaternion(f.g.quaternion).add(f.p);
        delta.copy(f.target.m.position).sub(mouth);
        const dist = delta.length();
        if (dist < 0.065 && f.cooldown === 0) {
          if (tankEnvironment.consumeFeed(f.target)) {
            f.target = null;
            f.eaten++;
            f.hunger = Math.max(0, f.hunger - rng(0.13, 0.24));
            f.cooldown = rng(2, 6);
            f.state = 'glide';
            f.restUntil = time + rng(0.5, 1.4);
            onEat();
          } else {
            f.target = null;
          }
        } else {
          const facing = f.target.m.position.clone().sub(f.p).normalize();
          const aim = f.target.m.position.clone().addScaledVector(facing, -0.245 * f.g.scale.x);
          const desired = aim
            .sub(f.p)
            .normalize()
            .multiplyScalar(clamp(dist * 1.1, 0.045, 0.62 + f.boldness * 0.2));
          force.addScaledVector(desired.sub(f.v), 1.55);
        }
      }

      if (!f.target) {
        if (time > f.wanderAt) {
          f.wander.set(rng(-4.1, 4.1), f.sp.layer + rng(-0.5, 0.3), rng(-1.7, 1.7));
          f.wanderAt = time + rng(4, 11);
          if (rand() < 0.2) {
            f.state = 'rest';
            f.restUntil = time + rng(0.6, 2.2);
          } else {
            f.state = 'cruise';
          }
        }
        if (time > f.restUntil && f.state !== 'cruise') f.state = 'cruise';
        const cruising = f.state === 'rest' ? 0.045 : f.state === 'glide' ? 0.13 : f.sp.cruise * (0.75 + 0.4 * f.boldness);
        delta.copy(f.wander).sub(f.p).normalize().multiplyScalar(cruising);
        force.addScaledVector(delta.sub(f.v), 0.75);
        force.y += (f.sp.layer - f.p.y) * 0.07;
      }

      const upper = f.target ? waterY - 0.055 : waterY - 0.28;
      for (const [key, bottom, top] of [
        ['x', -4.65, 4.65],
        ['y', 0.65, upper],
        ['z', -2.12, 2.12],
      ]) {
        const margin = key === 'y' && f.target ? 0.035 : 0.5;
        if (f.p[key] - bottom < margin) force[key] += (margin - (f.p[key] - bottom)) * 2.4;
        if (top - f.p[key] < margin) force[key] -= (margin - (top - f.p[key])) * 2.4;
      }
      for (const ob of activeObstacles) {
        delta.copy(f.p).sub(ob.p);
        const d = delta.length();
        if (d < ob.r + 0.25 && d > 0.001) force.addScaledVector(delta, ((ob.r + 0.25 - d) * 4) / d);
      }
      if (scare && scare.strength > 0.02 && scare.p) {
        delta.copy(f.p).sub(scare.p);
        const d = delta.length();
        if (d < 2.4 && d > 0.01) force.addScaledVector(delta, scare.strength / (d + 0.2));
      }

      force.addScaledVector(f.v, -0.22 * f.v.length());
      force.x += sloshVx * 0.035;
      force.z += sloshVz * 0.035;
      force.clampLength(0, 1.6);
      f.v.addScaledVector(force, dt);
      f.v.clampLength(0.025, f.target ? 0.82 : 0.58);
      f.p.addScaledVector(f.v, dt);

      for (const ob of activeObstacles) {
        delta.copy(f.p).sub(ob.p);
        const d = delta.length();
        const r = ob.r + 0.07;
        if (d < r && d > 0.001) {
          delta.multiplyScalar(1 / d);
          f.p.copy(ob.p).addScaledVector(delta, r);
          const inward = f.v.dot(delta);
          if (inward < 0) f.v.addScaledVector(delta, -inward);
        }
      }
      for (const [key, bottom, top] of [
        ['x', -4.7, 4.7],
        ['y', 0.55, waterY - 0.055],
        ['z', -2.2, 2.2],
      ]) {
        if (f.p[key] < bottom || f.p[key] > top) {
          f.p[key] = clamp(f.p[key], bottom, top);
          f.v[key] *= -0.15;
        }
      }
      f.g.position.copy(f.p);
      q.setFromUnitVectors(axis, direction.copy(f.v).normalize());
      f.g.quaternion.rotateTowards(q, dt * (f.target ? 2.3 : 1.4));
      f.phase += Math.PI * 2 * swimmingFrequency(f.v.length(), f.length) * dt;
    }
  }

  function setForTest(index, { hunger, cooldown, mealInterest, recheckFood = true } = {}) {
    const f = fishes[index];
    if (!f) throw new RangeError(`Invalid fish index: ${index}`);
    if (hunger !== undefined) f.hunger = hunger;
    if (cooldown !== undefined) f.cooldown = cooldown;
    if (mealInterest !== undefined) f.mealInterest = mealInterest;
    if (recheckFood) chooseFood(f);
  }

  function getVisibleCount() {
    return fishes.filter(f => f.g.visible).length;
  }

  function getFeedingCount() {
    return fishes.filter(f => f.g.visible && f.target).length;
  }

  function getSnapshot({ includeGeometryChecks = false } = {}) {
    return fishes.map(f => {
      const a = f.bodyGeo.attributes.position;
      let maxBendError = null;
      let normalsUnit = null;
      if (includeGeometryChecks) {
        const n = f.bodyGeo.attributes.normal;
        maxBendError = 0;
        normalsUnit = true;
        const glide = f.state === 'rest' ? 0.16 : 1;
        for (let i = 0; i < a.count; i++) {
          const expected = f.rest[i * 3 + 2] + bodyWave(clamp((0.245 - f.rest[i * 3]) / 0.635, 0, 1), f.phase, 0.635) * glide;
          const err = Math.abs(a.getZ(i) - expected);
          if (err > maxBendError) maxBendError = err;
          if (Math.abs(Math.hypot(n.getX(i), n.getY(i), n.getZ(i)) - 1) >= 1e-6) normalsUnit = false;
        }
      }
      return {
        id: f.id,
        speciesId: f.sp.id,
        blue: f.blue,
        redtail: f.redtail,
        visible: f.g.visible,
        position: { x: f.p.x, y: f.p.y, z: f.p.z },
        velocity: { x: f.v.x, y: f.v.y, z: f.v.z },
        quaternion: f.g.quaternion.toArray(),
        hunger: f.hunger,
        boldness: f.boldness,
        stress: f.stress,
        eaten: f.eaten,
        state: f.state,
        hasTarget: Boolean(f.target),
        phase: f.phase,
        length: f.length,
        bodyVertexCount: a.count,
        bodyNormalsUnit: normalsUnit,
        bodyBendError: maxBendError,
      };
    });
  }

  return {
    bendFish,
    updateVisuals,
    clearTargets,
    clearTargetForFeed,
    setSpeciesVisibility,
    notifyMeal,
    step,
    setForTest,
    getSnapshot,
    getVisibleCount,
    getFeedingCount,
    getSpeciesOf,
  };
}
