import * as T from './three.module.js';
import { METRES_PER_UNIT, terminalSpeed, clamp } from './biology.js';
import { shrimpBlocked, planShrimpRoute, safeShrimpPosition } from './shrimp-navigation.js';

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
    maxFeed = 280,
    maxFeedAge = 180,
    onWaterEntry = () => {},
    onFeedRemoved = () => {},
  } = options;

  if (!root) throw new Error('createTankEnvironment requires a Three.js root Object3D');

  const rand = typeof customRandom === 'function' ? customRandom : createDefaultRandom();
  const rng = (a, b) => a + (b - a) * rand();
  const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);

  let activeObstacles = Array.isArray(obstacles) ? obstacles.slice() : [];
  const feeds = [];
  const activeFeed = new Set();
  const feedGeo = new T.IcosahedronGeometry(1, 1);
  const feedMat = new T.MeshStandardMaterial({ color: 0xc49a62, roughness: 0.95 });
  const sinkingMat = new T.MeshStandardMaterial({ color: 0x87603b, roughness: 1 });
  const bloodwormMaterial = new T.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.32,
    metalness: 0,
  });
  let nextFeedId = 1;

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

  function getSloshSurfaceY(x, z, slosh) {
    return (
      waterY +
      (Math.tanh(slosh.x) * 0.22 * x) / 5 +
      (Math.tanh(slosh.z) * 0.22 * z) / 2.5
    );
  }

  function spawnFeed(x, z, kind = 'pellet', spawnOptions = {}) {
    const feedKind = kind === 'bloodworm' || kind === 'sinking' ? kind : 'pellet';
    const requestedCount = spawnOptions.count ?? (feedKind === 'bloodworm' ? 5 : 14);
    const count = Math.max(0, Math.min(requestedCount, maxFeed));
    const spread = spawnOptions.spread ?? 0.3;

    while (feeds.length > 0 && feeds.length + count > maxFeed) {
      removeFeed(feeds[0], 'evicted');
    }

    const spawned = [];

    for (let i = 0; i < count; i++) {
      const diameterMM = rng(0.25, 0.55);
      const radius = diameterMM / 1000 / METRES_PER_UNIT / 2;
      const m = new T.Mesh(feedGeo, feedMat);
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
        id: nextFeedId++,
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
        floatTime: spawnOptions.floatTime ?? (feedKind !== 'pellet' ? 0 : rng(3, 14)),
        sinkSpeed:
          feedKind === 'sinking'
            ? 0.24
            : feedKind === 'bloodworm'
            ? 0.045
            : terminalSpeed(diameterMM / 1000, rng(997.8, 1006)) / METRES_PER_UNIT,
      };
      feeds.push(item);
      activeFeed.add(item);
      spawned.push(item);
    }

    return spawned;
  }

  function stepFeed(dt, { time = 0, flow = 0.45, slosh = { x: 0, z: 0, vx: 0, vz: 0 } } = {}) {
    for (const feed of feeds) {
      if (feed.kind === 'bloodworm' && !feed.settled) {
        feed.m.rotation.z += dt * 0.35;
        feed.m.rotation.y += dt * 0.2;
      }
      if (feed.settled) {
        feed.age += dt;
        continue;
      }
      if (feed.airborne) {
        feed.vy -= (9.81 / METRES_PER_UNIT) * dt;
        feed.m.position.x = clamp(feed.m.position.x + feed.vx * dt, -4.7, 4.7);
        feed.m.position.z = clamp(feed.m.position.z + feed.vz * dt, -2.25, 2.25);
        feed.m.position.y += feed.vy * dt;
        const surfaceY = getSloshSurfaceY(feed.m.position.x, feed.m.position.z, slosh);
        if (feed.m.position.y <= surfaceY) {
          feed.airborne = false;
          feed.m.position.y = surfaceY - 0.012;
          feed.vy = -Math.min(0.12, Math.abs(feed.vy) * 0.012);
          onWaterEntry(feed.m.position.x, feed.m.position.z, 0.025);
        }
        continue;
      }
      feed.age += dt;
      const terminal = feed.age < feed.floatTime ? 0 : -feed.sinkSpeed;
      feed.vy += (terminal - feed.vy) * (1 - Math.exp(-dt * 6));
      feed.m.position.y += feed.vy * dt;
      if (feed.age < feed.floatTime) {
        feed.m.position.y = getSloshSurfaceY(feed.m.position.x, feed.m.position.z, slosh) - 0.012;
      }
      feed.m.position.x = clamp(
        feed.m.position.x + (Math.sin(time * 0.6 + feed.m.position.z) * flow * 0.018 + slosh.vx * 0.02) * dt,
        -4.7,
        4.7
      );
      feed.m.position.z = clamp(
        feed.m.position.z + Math.cos(time * 0.45 + feed.m.position.x) * flow * 0.01 * dt,
        -2.25,
        2.25
      );

      const floor = terrainHeight(feed.m.position.x, feed.m.position.z) + 0.025;
      if (feed.m.position.y < floor) {
        feed.m.position.y = floor;
        feed.settled = true;
        feed.vy = 0;
      }
    }

    for (let i = feeds.length - 1; i >= 0; i--) {
      if (feeds[i].age > maxFeedAge) {
        removeFeed(feeds[i], 'expired');
      }
    }
  }

  function updateFeedVisibility(camera, viewportHeight = 700) {
    const height = Math.max(1, viewportHeight);
    const unitPerPixel = (2 * Math.tan((camera.fov * Math.PI) / 360)) / height;
    for (const feed of feeds) {
      if (feed.kind === 'sinking') {
        feed.m.scale.set(0.028, 0.012, 0.028);
        continue;
      }
      if (feed.kind === 'bloodworm') {
        const pixelsPerUnit = 1 / (camera.position.distanceTo(feed.m.position) * unitPerPixel);
        feed.m.scale.setScalar(Math.max(1, 14 / (feed.m.geometry.userData.visibleLength * pixelsPerUnit)));
        continue;
      }
      const radius = Math.max(feed.physicalRadius, 0.9 * camera.position.distanceTo(feed.m.position) * unitPerPixel);
      feed.m.scale.setScalar(radius);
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
    return activeObstacles.slice();
  }

  function setObstacles(nextObstacles = []) {
    activeObstacles = Array.isArray(nextObstacles) ? nextObstacles.slice() : [];
    return getObstacles();
  }

  function isBottomBlocked(x, z) {
    return shrimpBlocked(x, z, activeObstacles, terrainHeight);
  }

  function planBottomRoute(position, goal) {
    return planShrimpRoute(position, goal, activeObstacles, terrainHeight);
  }

  function findSafeBottomPosition(preferred, occupied = []) {
    return safeShrimpPosition(preferred, activeObstacles, terrainHeight, occupied);
  }

  function getEdibleFeed(filter) {
    if (!filter) return feeds.slice();
    return feeds.filter(feed => {
      if (filter.kind !== undefined && feed.kind !== filter.kind) return false;
      if (filter.airborne !== undefined && feed.airborne !== filter.airborne) return false;
      if (filter.settled !== undefined && feed.settled !== filter.settled) return false;
      return true;
    });
  }

  function removeFeed(feed, reason) {
    if (!feed || !activeFeed.has(feed)) return false;
    activeFeed.delete(feed);
    const index = feeds.indexOf(feed);
    if (index !== -1) feeds.splice(index, 1);
    root.remove(feed.m);
    if (feed.ownsGeometry && feed.m.geometry) {
      feed.m.geometry.dispose();
    }
    onFeedRemoved(feed, reason);
    return true;
  }

  function consumeFeed(feed) {
    return removeFeed(feed, 'consumed');
  }

  function clearFeed() {
    while (feeds.length > 0) {
      removeFeed(feeds[0], 'cleared');
    }
  }

  function isFeedActive(feed) {
    return Boolean(feed && activeFeed.has(feed));
  }

  function getFeedCount() {
    return feeds.length;
  }

  function getFeedSnapshot() {
    return feeds.map(feed => ({
      id: feed.id,
      kind: feed.kind,
      diameterMM: feed.diameterMM,
      physicalRadius: feed.physicalRadius,
      airborne: Boolean(feed.airborne),
      settled: Boolean(feed.settled),
      sinkSpeed: feed.sinkSpeed,
      age: feed.age,
      position: { x: feed.m.position.x, y: feed.m.position.y, z: feed.m.position.z },
      scale: { x: feed.m.scale.x, y: feed.m.scale.y, z: feed.m.scale.z },
      visibleLength: feed.m.geometry.userData?.visibleLength ?? null,
    }));
  }

  return {
    getGroundY,
    getObstacles,
    setObstacles,
    isBottomBlocked,
    planBottomRoute,
    findSafeBottomPosition,
    getEdibleFeed,
    isFeedActive,
    consumeFeed,
    getFeedCount,
    getFeedSnapshot,
    spawnFeed,
    stepFeed,
    updateFeedVisibility,
    clearFeed,
    createBloodwormSample,
  };
}
