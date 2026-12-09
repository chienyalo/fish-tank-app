import * as T from './three.module.js';
import { METRES_PER_UNIT, terminalSpeed, clamp } from './biology.js';

function createDefaultRandom(initialSeed = 223) {
  let seed = initialSeed >>> 0;
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

export function createTankEnvironment(options = {}) {
  const {
    root,
    terrainHeight = () => 0,
    obstacles = [],
    waterY = 4.97,
    random: customRandom,
    maxFoods = 280,
    maxFoodAge = 180,
    onWaterEntry = () => {},
    onFoodRemoved = () => {},
  } = options;

  if (!root) throw new Error('createTankEnvironment requires a Three.js root Object3D');

  const rand = typeof customRandom === 'function' ? customRandom : createDefaultRandom();
  const rng = (a, b) => a + (b - a) * rand();
  const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);

  const foods = [];
  const activeFoods = new Set();
  const foodGeo = new T.IcosahedronGeometry(1, 1);
  const foodMat = new T.MeshStandardMaterial({ color: 0xc49a62, roughness: 0.95 });
  const sinkingMat = new T.MeshStandardMaterial({ color: 0x87603b, roughness: 1 });
  const bloodwormMaterial = new T.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.32,
    metalness: 0,
  });
  let nextFoodId = 1;

  function makeBloodwormGeometry() {
    const length = rng(0.065, 0.095);
    const bend = rng(0.018, 0.032);
    const phase = rng(0, Math.PI * 2);
    const waves = rand() < 0.5 ? 1 : 2;
    const curve = new T.CatmullRomCurve3(
      Array.from({ length: 7 }, (_, i) => {
        const t = i / 6;
        return V(
          (t - 0.5) * length,
          Math.sin(t * Math.PI * waves + phase) * bend,
          Math.sin(t * Math.PI + phase) * bend * 0.45
        );
      })
    );
    const segments = 32;
    const sides = 7;
    const radius = rng(0.0014, 0.0019);
    const geo = new T.TubeGeometry(curve, segments, radius, sides, false);
    const pos = geo.attributes.position;
    const col = [];
    for (let j = 0; j <= segments; j++) {
      const t = j / segments;
      const center = curve.getPointAt(t);
      const taper = 0.42 + 0.58 * Math.pow(Math.sin(Math.PI * t), 0.35);
      const rings = 1 - 0.055 * Math.pow(Math.cos(t * Math.PI * 12), 8);
      const c = new T.Color(0xa51d2d).lerp(new T.Color(0xc9362c), 0.25 + 0.18 * Math.sin(t * 11 + phase));
      c.multiplyScalar(0.9 + 0.1 * Math.sin(t * Math.PI * 24));
      for (let k = 0; k <= sides; k++) {
        const n = j * (sides + 1) + k;
        const v = V().fromBufferAttribute(pos, n).sub(center).multiplyScalar(taper * rings).add(center);
        pos.setXYZ(n, v.x, v.y, v.z);
        col.push(c.r, c.g, c.b);
      }
    }
    geo.setAttribute('color', new T.Float32BufferAttribute(col, 3));
    geo.computeVertexNormals();
    geo.computeBoundingBox();
    const size = geo.boundingBox.getSize(V());
    geo.userData.visibleLength = Math.max(size.x, size.y, size.z);
    return geo;
  }

  function spawnFood(x, z, kind = 'pellet', spawnOptions = {}) {
    const feedKind = kind === 'bloodworm' || kind === 'sinking' ? kind : 'pellet';
    const count = spawnOptions.count ?? (feedKind === 'bloodworm' ? 5 : 14);
    const spread = spawnOptions.spread ?? 0.3;

    while (foods.length > 0 && foods.length + count > maxFoods) {
      removeFood(foods[0], 'evicted');
    }

    const spawned = [];

    for (let i = 0; i < count; i++) {
      const diameterMM = rng(0.25, 0.55);
      const radius = diameterMM / 1000 / METRES_PER_UNIT / 2;
      const m = new T.Mesh(foodGeo, foodMat);
      m.scale.setScalar(radius);
      const px = spread === 0 ? clamp(x, -4.5, 4.5) : clamp(x + rng(-spread, spread), -4.5, 4.5);
      const py = spawnOptions.y !== undefined ? spawnOptions.y : waterY + rng(0.3, 0.65);
      const pz = spread === 0 ? clamp(z, -2.1, 2.1) : clamp(z + rng(-spread, spread), -2.1, 2.1);
      m.position.set(px, py, pz);
      root.add(m);

      let ownsGeometry = false;
      if (feedKind === 'bloodworm') {
        m.geometry = makeBloodwormGeometry();
        m.material = bloodwormMaterial;
        m.scale.setScalar(1);
        m.rotation.set(rand() * 3, rand() * 6, rand() * 3);
        ownsGeometry = true;
      }
      if (feedKind === 'sinking') {
        m.material = sinkingMat;
        m.scale.set(0.028, 0.012, 0.028);
      }

      const item = {
        id: nextFoodId++,
        kind: feedKind,
        m,
        ownsGeometry,
        diameterMM,
        physicalRadius: radius,
        airborne: spawnOptions.airborne ?? true,
        settled: spawnOptions.settled ?? false,
        vx: rng(-0.35, 0.35),
        vz: rng(-0.3, 0.3),
        vy: rng(-0.15, 0),
        age: 0,
        floatTime: feedKind !== 'pellet' ? 0 : rng(3, 14),
        sinkSpeed:
          feedKind === 'sinking'
            ? 0.24
            : feedKind === 'bloodworm'
            ? 0.045
            : terminalSpeed(diameterMM / 1000, rng(997.8, 1006)) / METRES_PER_UNIT,
      };
      foods.push(item);
      activeFoods.add(item);
      spawned.push(item);
    }

    return spawned;
  }

  function stepFoods(dt, { time = 0, flow = 0.45, slosh = { x: 0, z: 0, vx: 0, vz: 0 } } = {}) {
    for (const food of foods) {
      if (food.kind === 'bloodworm' && !food.settled) {
        food.m.rotation.z += dt * 0.35;
        food.m.rotation.y += dt * 0.2;
      }
      if (food.settled) {
        food.age += dt;
        continue;
      }
      if (food.airborne) {
        food.vy -= (9.81 / METRES_PER_UNIT) * dt;
        food.m.position.x = clamp(food.m.position.x + food.vx * dt, -4.7, 4.7);
        food.m.position.z = clamp(food.m.position.z + food.vz * dt, -2.25, 2.25);
        food.m.position.y += food.vy * dt;
        const surfaceY =
          waterY +
          (Math.tanh(slosh.x) * 0.22 * food.m.position.x) / 5 +
          (Math.tanh(slosh.z) * 0.22 * food.m.position.z) / 2.5;
        if (food.m.position.y <= surfaceY) {
          food.airborne = false;
          food.m.position.y = surfaceY - 0.012;
          food.vy = -Math.min(0.12, Math.abs(food.vy) * 0.012);
          onWaterEntry(food.m.position.x, food.m.position.z, 0.025);
        }
        continue;
      }
      food.age += dt;
      const terminal = food.age < food.floatTime ? 0 : -food.sinkSpeed;
      food.vy += (terminal - food.vy) * (1 - Math.exp(-dt * 6));
      food.m.position.y += food.vy * dt;
      if (food.age < food.floatTime) {
        food.m.position.y =
          waterY -
          0.012 +
          (Math.tanh(slosh.x) * 0.22 * food.m.position.x) / 5 +
          (Math.tanh(slosh.z) * 0.22 * food.m.position.z) / 2.5;
      }
      food.m.position.x = clamp(
        food.m.position.x + (Math.sin(time * 0.6 + food.m.position.z) * flow * 0.018 + slosh.vx * 0.02) * dt,
        -4.7,
        4.7
      );
      food.m.position.z = clamp(
        food.m.position.z + Math.cos(time * 0.45 + food.m.position.x) * flow * 0.01 * dt,
        -2.25,
        2.25
      );

      const floor = terrainHeight(food.m.position.x, food.m.position.z) + 0.025;
      if (food.m.position.y < floor) {
        food.m.position.y = floor;
        food.settled = true;
        food.vy = 0;
      }
    }

    for (let i = foods.length - 1; i >= 0; i--) {
      if (foods[i].age > maxFoodAge) {
        removeFood(foods[i], 'expired');
      }
    }
  }

  function updateFoodVisibility(camera, viewportHeight = 700) {
    const height = Math.max(1, viewportHeight);
    const unitPerPixel = (2 * Math.tan((camera.fov * Math.PI) / 360)) / height;
    for (const food of foods) {
      if (food.kind === 'sinking') {
        food.m.scale.set(0.028, 0.012, 0.028);
        continue;
      }
      if (food.kind === 'bloodworm') {
        const pixelsPerUnit = 1 / (camera.position.distanceTo(food.m.position) * unitPerPixel);
        food.m.scale.setScalar(Math.max(1, 14 / (food.m.geometry.userData.visibleLength * pixelsPerUnit)));
        continue;
      }
      const radius = Math.max(food.physicalRadius, 0.9 * camera.position.distanceTo(food.m.position) * unitPerPixel);
      food.m.scale.setScalar(radius);
    }
  }

  function createBloodwormSample() {
    const geo = makeBloodwormGeometry();
    const positions = [...geo.attributes.position.array];
    const sample = {
      positionCount: geo.attributes.position.count,
      colorCount: geo.attributes.color.count,
      positions,
      allFinite: positions.every(Number.isFinite),
      visibleLength: geo.userData.visibleLength,
    };
    geo.dispose();
    return sample;
  }

  function getGroundY(x, z) {
    return terrainHeight(x, z);
  }

  function getObstacles() {
    return obstacles.slice();
  }

  function getEdibleFoods(filter) {
    if (!filter) return foods.slice();
    return foods.filter(food => {
      if (filter.kind !== undefined && food.kind !== filter.kind) return false;
      if (filter.airborne !== undefined && food.airborne !== filter.airborne) return false;
      if (filter.settled !== undefined && food.settled !== filter.settled) return false;
      return true;
    });
  }

  function removeFood(food, reason) {
    if (!food || !activeFoods.has(food)) return false;
    activeFoods.delete(food);
    const index = foods.indexOf(food);
    if (index !== -1) foods.splice(index, 1);
    root.remove(food.m);
    if (food.ownsGeometry && food.m.geometry) {
      food.m.geometry.dispose();
    }
    onFoodRemoved(food, reason);
    return true;
  }

  function consumeFood(food) {
    return removeFood(food, 'consumed');
  }

  function clearFoods() {
    while (foods.length > 0) {
      removeFood(foods[0], 'cleared');
    }
  }

  function isFoodActive(food) {
    return Boolean(food && activeFoods.has(food));
  }

  function getFoodCount() {
    return foods.length;
  }

  function getFoodsSnapshot() {
    return foods.map(food => ({
      id: food.id,
      kind: food.kind,
      diameterMM: food.diameterMM,
      physicalRadius: food.physicalRadius,
      airborne: Boolean(food.airborne),
      settled: Boolean(food.settled),
      sinkSpeed: food.sinkSpeed,
      age: food.age,
      position: { x: food.m.position.x, y: food.m.position.y, z: food.m.position.z },
      scale: { x: food.m.scale.x, y: food.m.scale.y, z: food.m.scale.z },
      visibleLength: food.m.geometry.userData?.visibleLength ?? null,
    }));
  }

  return {
    getGroundY,
    getObstacles,
    getEdibleFoods,
    isFoodActive,
    consumeFood,
    getFoodCount,
    getFoodsSnapshot,
    spawnFood,
    stepFoods,
    updateFoodVisibility,
    clearFoods,
    createBloodwormSample,
  };
}
