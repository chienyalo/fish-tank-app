// Shared footprint test, grid pathfinding, and safe-spawn queries for bottom-dwelling residents.

const SHRIMP_HEIGHT_OFFSET = 0.07;
const SHRIMP_CLEARANCE_MARGIN = 0.085;

const STEP = 0.12;
const NX = 76;
const NZ = 37;
const X0 = -4.5;
const Z0 = -2.16;

const CARDINAL_DIRS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

function gridPoint(index) {
  return {
    x: X0 + (index % NX) * STEP,
    z: Z0 + Math.floor(index / NX) * STEP,
  };
}

function nearestOpenCell(target, indices, open) {
  let best = -1;
  let bestDistSq = Infinity;
  for (const i of indices) {
    if (!open[i]) continue;
    const p = gridPoint(i);
    const distSq = (target.x - p.x) ** 2 + (target.z - p.z) ** 2;
    if (distSq < bestDistSq) {
      bestDistSq = distSq;
      best = i;
    }
  }
  return best;
}

export function shrimpBlocked(x, z, obstacles, height) {
  const y = height(x, z) + SHRIMP_HEIGHT_OFFSET;
  return obstacles.some(o => {
    const shape = o.shrimpShape;
    if (shape) {
      const cos = Math.cos(shape.yaw);
      const sin = Math.sin(shape.yaw);
      const dx = x - o.p.x;
      const dz = z - o.p.z;
      const lx = dx * cos - dz * sin;
      const lz = dx * sin + dz * cos;
      const dy = (y - o.p.y) / shape.sy;
      if (Math.abs(dy) >= 1) return false;
      const k = Math.sqrt(1 - dy * dy);
      return (
        (lx / (shape.sx * k + SHRIMP_CLEARANCE_MARGIN)) ** 2 +
        (lz / (shape.sz * k + SHRIMP_CLEARANCE_MARGIN)) ** 2 < 1
      );
    }

    const r = o.shrimpRadius ?? o.r;
    const dy = y - o.p.y;
    return (
      Math.abs(dy) < r &&
      Math.hypot(x - o.p.x, z - o.p.z) < Math.sqrt(r * r - dy * dy) + SHRIMP_CLEARANCE_MARGIN
    );
  });
}

export function planShrimpRoute(position, goal, obstacles, height) {
  const open = new Uint8Array(NX * NZ);
  for (let i = 0; i < open.length; i++) {
    const p = gridPoint(i);
    open[i] = !shrimpBlocked(p.x, p.z, obstacles, height);
  }

  const start = nearestOpenCell(position, open.keys(), open);
  if (start < 0) return [];

  const parent = new Int32Array(open.length).fill(-1);
  const queue = [start];
  parent[start] = start;

  for (let head = 0; head < queue.length; head++) {
    const i = queue[head];
    const gx = i % NX;
    const gz = Math.floor(i / NX);
    for (const [dx, dz] of CARDINAL_DIRS) {
      const nextX = gx + dx;
      const nextZ = gz + dz;
      if (nextX < 0 || nextX >= NX || nextZ < 0 || nextZ >= NZ) continue;
      const j = nextZ * NX + nextX;
      if (!open[j] || parent[j] !== -1) continue;
      const a = gridPoint(i);
      const b = gridPoint(j);
      if (shrimpBlocked((a.x + b.x) / 2, (a.z + b.z) / 2, obstacles, height)) continue;
      parent[j] = i;
      queue.push(j);
    }
  }

  let end = nearestOpenCell(goal, queue, open);
  if (end === start && queue.length > 1) {
    end = queue.reduce((best, i) => {
      const a = gridPoint(i);
      const b = gridPoint(best);
      return Math.hypot(a.x - position.x, a.z - position.z) > Math.hypot(b.x - position.x, b.z - position.z)
        ? i
        : best;
    }, start);
  }

  const route = [];
  for (let i = end; i !== start; i = parent[i]) {
    route.push(gridPoint(i));
  }
  route.push(gridPoint(start));
  route.reverse();
  route.escape = shrimpBlocked(position.x, position.z, obstacles, height);
  return route;
}

export function safeShrimpPosition(preferred, obstacles, height, occupied = []) {
  const route = planShrimpRoute(preferred, { x: 0, z: 2 }, obstacles, height);
  const candidates = [...route];
  for (let z = 1.95; z >= -2; z -= 0.15) {
    for (let x = -4.35; x <= 4.35; x += 0.15) {
      candidates.push({ x, z });
    }
  }
  return (
    candidates.find(
      p =>
        !shrimpBlocked(p.x, p.z, obstacles, height) &&
        occupied.every(q => Math.hypot(p.x - q.x, p.z - q.z) > 0.3)
    ) ||
    route[0] ||
    preferred
  );
}
