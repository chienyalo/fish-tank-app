import * as T from './three.module.js';

const HALLOWEEN_PUMPKINS = [
  [-2.85, 1.05, 0.78],
  [1.05, 1.55, 0.46],
  [-4.1, 2.02, 0.22],
  [-0.5, 2.03, 0.22],
  [2.0, 2.02, 0.22],
  [4.2, 1.95, 0.24],
];

const HALLOWEEN_CLEARING_ZONES = [
  ...HALLOWEEN_PUMPKINS,
  [3.25, 1.1, 0.75],
  [-0.65, 1.25, 0.4],
];

function addMesh(parent, geo, mat, x, y, z, receiveShadow = false) {
  const m = new T.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  if (receiveShadow) m.receiveShadow = true;
  parent.add(m);
  return m;
}

export function buildHalloweenScenery(root, groundY) {
  const group = new T.Group();
  group.visible = false;
  root.add(group);

  const obstacles = [];
  const orange = new T.MeshStandardMaterial({ color: 0xf18a20, roughness: 0.47 });
  const stone = new T.MeshStandardMaterial({ color: 0x727080, roughness: 1 });
  const dark = new T.MeshStandardMaterial({ color: 0x282033, roughness: 0.9 });
  const glow = new T.MeshBasicMaterial({ color: 0xffc04d });
  const bone = new T.MeshStandardMaterial({ color: 0xcac0aa, roughness: 0.9 });

  function addLimb(a, b, radius) {
    const av = new T.Vector3(...a);
    const bv = new T.Vector3(...b);
    const dir = bv.clone().sub(av);
    const mid = av.clone().add(bv).multiplyScalar(0.5);
    const m = addMesh(
      group,
      new T.CylinderGeometry(radius * 0.45, radius, dir.length(), 7),
      dark,
      mid.x,
      mid.y,
      mid.z
    );
    m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), dir.normalize());
  }

  function addCarvedPumpkin(x, z, size) {
    const y = groundY(x, z) + size * 0.82 + 0.06;
    const pumpkin = new T.Group();
    pumpkin.position.set(x, y, z);
    group.add(pumpkin);

    const shape = new T.Shape();
    shape.moveTo(0, size * 0.72);
    shape.bezierCurveTo(size * 0.75, size * 0.98, size * 1.15, size * 0.5, size * 0.96, -size * 0.08);
    shape.bezierCurveTo(size * 0.92, -size * 0.65, size * 0.45, -size * 0.82, 0, -size * 0.72);
    shape.bezierCurveTo(-size * 0.45, -size * 0.82, -size * 0.92, -size * 0.65, -size * 0.96, -size * 0.08);
    shape.bezierCurveTo(-size * 1.15, size * 0.5, -size * 0.75, size * 0.98, 0, size * 0.72);

    function addHole(points) {
      const path = new T.Path();
      points.forEach(([px, py], i) => {
        if (i) path.lineTo(px * size, py * size);
        else path.moveTo(px * size, py * size);
      });
      path.closePath();
      shape.holes.push(path);
    }

    addHole([[-0.59, 0.16], [-0.33, 0.48], [-0.16, 0.12]]);
    addHole([[0.16, 0.12], [0.33, 0.48], [0.59, 0.16]]);
    addHole([[-0.12, -0.08], [0, 0.18], [0.12, -0.08]]);
    addHole([
      [-0.68, -0.18], [-0.47, -0.27], [-0.37, -0.28], [-0.35, -0.36],
      [-0.22, -0.37], [-0.21, -0.29], [0.1, -0.29], [0.36, -0.26],
      [0.67, -0.16], [0.53, -0.37], [0.32, -0.51], [0.19, -0.54],
      [0.18, -0.43], [0.03, -0.44], [0.03, -0.57], [-0.2, -0.55],
      [-0.45, -0.43],
    ]);

    const bodyGeo = new T.SphereGeometry(size, 64, 40);
    const bp = bodyGeo.attributes.position;
    for (let i = 0; i < bp.count; i++) {
      const bx = bp.getX(i);
      const by = bp.getY(i);
      const bz = bp.getZ(i);
      const angle = Math.atan2(bz, bx);
      const rib = 1 + 0.075 * Math.cos(angle * 10);
      bp.setXYZ(i, bx * rib, by * 0.83, bz * rib * 0.82);
    }
    bodyGeo.computeVertexNormals();
    const body = new T.Mesh(bodyGeo, orange);
    body.castShadow = true;
    pumpkin.add(body);

    // Closed solid body with luminous facial cutouts projected onto its curved front.
    const faceMaterial = new T.MeshStandardMaterial({
      color: 0xffdc65,
      emissive: 0xffa318,
      emissiveIntensity: 0.8,
      roughness: 0.5,
      side: T.DoubleSide,
    });

    for (const path of shape.holes) {
      const source = new T.ShapeGeometry(new T.Shape(path.getPoints()), 20).toNonIndexed();
      const sp = source.attributes.position;
      const points = [];

      function subdivideTriangle(a, b, c, level) {
        if (level) {
          const ab = a.clone().add(b).multiplyScalar(0.5);
          const bc = b.clone().add(c).multiplyScalar(0.5);
          const ca = c.clone().add(a).multiplyScalar(0.5);
          subdivideTriangle(a, ab, ca, level - 1);
          subdivideTriangle(ab, b, bc, level - 1);
          subdivideTriangle(ca, bc, c, level - 1);
          subdivideTriangle(ab, bc, ca, level - 1);
        } else {
          for (const v of [a, b, c]) {
            const pz = size * 0.82 * Math.sqrt(Math.max(0, 1 - (v.x / size) ** 2 - (v.y / (size * 0.83)) ** 2));
            const angle = Math.atan2(pz / 0.82, v.x);
            points.push(v.x, v.y, pz * (1 + 0.075 * Math.cos(angle * 10)) + 0.012);
          }
        }
      }

      for (let i = 0; i < sp.count; i += 3) {
        subdivideTriangle(
          new T.Vector3().fromBufferAttribute(sp, i),
          new T.Vector3().fromBufferAttribute(sp, i + 1),
          new T.Vector3().fromBufferAttribute(sp, i + 2),
          4
        );
      }

      const geo = new T.BufferGeometry();
      geo.setAttribute('position', new T.Float32BufferAttribute(points, 3));
      geo.computeVertexNormals();
      pumpkin.add(new T.Mesh(geo, faceMaterial));
      source.dispose();
    }

    const stemCurve = new T.CatmullRomCurve3([
      new T.Vector3(0, size * 0.75, 0),
      new T.Vector3(size * 0.04, size * 1.02, 0),
      new T.Vector3(size * 0.18, size * 1.2, -size * 0.03),
      new T.Vector3(size * 0.34, size * 1.28, -size * 0.04),
    ]);
    const stem = new T.Mesh(
      new T.TubeGeometry(stemCurve, 18, size * 0.065, 8, false),
      new T.MeshStandardMaterial({ color: 0x65502c, roughness: 0.85 })
    );
    pumpkin.add(stem);

    obstacles.push({ p: new T.Vector3(x, y, z), r: size + 0.12 });
  }

  // Pumpkins
  for (const [x, z, size] of HALLOWEEN_PUMPKINS) {
    addCarvedPumpkin(x, z, size);
  }

  // Tombstones
  for (const [x, z] of [[-2.3, -1.05], [2.5, -1.05]]) {
    const y = groundY(x, z);
    const slab = addMesh(group, new T.BoxGeometry(0.43, 0.57, 0.13), stone, x, y + 0.32, z);
    slab.rotation.z = 0.12;
    const cap = addMesh(group, new T.CylinderGeometry(0.215, 0.215, 0.13, 16), stone, x, y + 0.61, z);
    cap.rotation.x = Math.PI / 2;
    addMesh(group, new T.BoxGeometry(0.035, 0.24, 0.015), dark, x, y + 0.4, z + 0.076);
    addMesh(group, new T.BoxGeometry(0.16, 0.035, 0.015), dark, x, y + 0.44, z + 0.076);
    obstacles.push({ p: new T.Vector3(x, y + 0.35, z), r: 0.33 });
  }

  // Sunken boat
  const boat = new T.Group();
  boat.position.set(0.2, groundY(0.2, -0.8) + 0.15, -0.8);
  boat.rotation.z = -0.18;
  group.add(boat);
  for (let i = 0; i < 7; i++) {
    const plank = new T.Mesh(new T.BoxGeometry(1.15, 0.06, 0.09), dark);
    plank.position.set(0, 0.04 * Math.abs(i - 3), i * 0.1 - 0.3);
    boat.add(plank);
  }
  const mast = new T.Mesh(new T.CylinderGeometry(0.025, 0.035, 0.85, 6), stone);
  mast.position.y = 0.42;
  boat.add(mast);
  obstacles.push({ p: boat.position.clone().add(new T.Vector3(0, 0.2, 0)), r: 0.65 });

  // Sparse rear silhouettes leave the center and foreground open.
  for (const x of [-3.9, 3.9]) {
    const y = groundY(x, -1.6);
    addLimb([x, y, -1.6], [x * 0.94, y + 1.9, -1.6], 0.12);
    for (const side of [-1, 1]) {
      addLimb([x * 0.97, y + 1, -1.6], [x + side * 0.55, y + 1.6, -1.65], 0.055);
      addLimb([x + side * 0.55, y + 1.6, -1.65], [x + side * 0.7, y + 1.95, -1.65], 0.025);
    }
    obstacles.push({ p: new T.Vector3(x, y + 0.9, -1.6), r: 0.2 });
  }

  // Low decorations enrich the open ground while keeping the hero pumpkins exposed.
  for (let i = 0; i < 9; i++) {
    const x = -4.4 + i * 1.08;
    const z = -1.95;
    addMesh(group, new T.BoxGeometry(0.045, 0.6, 0.045), dark, x, groundY(x, z) + 0.3, z);
    for (const railY of [0.19, 0.42]) {
      addMesh(group, new T.BoxGeometry(1, 0.035, 0.035), dark, x + 0.45, groundY(x, z) + railY, z);
    }
  }

  for (const x of [-3.7, 3.75]) {
    const y = groundY(x, 1.7);
    addMesh(group, new T.CylinderGeometry(0.14, 0.18, 0.055, 12), stone, x, y + 0.03, 1.7);
    addMesh(group, new T.CylinderGeometry(0.025, 0.025, 0.35, 8), bone, x, y + 0.22, 1.7);
    addMesh(group, new T.SphereGeometry(0.045, 10, 7), glow, x, y + 0.42, 1.7);
  }

  for (const [x, z] of [[-1.8, 0.8], [2.4, 1.7], [-3.8, -0.3]]) {
    const y = groundY(x, z);
    const skull = addMesh(group, new T.SphereGeometry(0.13, 12, 9), bone, x, y + 0.13, z);
    skull.scale.set(1, 0.9, 0.8);
    for (const side of [-1, 1]) {
      addMesh(group, new T.SphereGeometry(0.036, 8, 6), dark, x + side * 0.05, y + 0.15, z + 0.092);
    }
    addMesh(group, new T.BoxGeometry(0.12, 0.04, 0.07), bone, x, y + 0.035, z + 0.06);
  }

  for (const x of [-3.3, 3.3]) {
    const web = new T.Group();
    web.position.set(x, groundY(x, -1.3) + 1.5, -1.3);
    group.add(web);
    const lines = [];
    for (let k = 0; k < 8; k++) {
      const a = (k * Math.PI) / 4;
      lines.push(new T.Vector3(), new T.Vector3(Math.cos(a) * 0.36, Math.sin(a) * 0.36, 0));
    }
    for (const r of [0.12, 0.23, 0.34]) {
      for (let k = 0; k < 8; k++) {
        const a = (k * Math.PI) / 4;
        const b = ((k + 1) * Math.PI) / 4;
        lines.push(
          new T.Vector3(Math.cos(a) * r, Math.sin(a) * r, 0),
          new T.Vector3(Math.cos(b) * r, Math.sin(b) * r, 0)
        );
      }
    }
    web.add(
      new T.LineSegments(
        new T.BufferGeometry().setFromPoints(lines),
        new T.LineBasicMaterial({ color: 0xb6a5cb, transparent: true, opacity: 0.55 })
      )
    );
  }

  // Large right-hand skull and crooked branches balance the left pumpkin.
  const skullRoot = new T.Group();
  skullRoot.position.set(3.25, groundY(3.25, 1.1) + 0.62, 1.1);
  group.add(skullRoot);

  function addSkullPart(geo, material, x, y, z, sx = 1, sy = 1, sz = 1) {
    const m = new T.Mesh(geo, material);
    m.position.set(x, y, z);
    m.scale.set(sx, sy, sz);
    m.castShadow = true;
    skullRoot.add(m);
    return m;
  }

  addSkullPart(new T.SphereGeometry(0.58, 24, 18), bone, 0, 0.2, 0, 1, 1.08, 0.8);
  addSkullPart(new T.BoxGeometry(0.63, 0.32, 0.48), bone, 0, -0.32, 0.02);
  for (const side of [-1, 1]) {
    addSkullPart(new T.SphereGeometry(0.21, 16, 12), dark, side * 0.255, 0.18, 0.405, 1, 0.95, 0.35);
    addSkullPart(new T.SphereGeometry(0.16, 12, 9), bone, side * 0.4, -0.13, 0.16);
  }
  const nose = addSkullPart(new T.ConeGeometry(0.12, 0.19, 3), dark, 0, -0.08, 0.45);
  nose.rotation.x = Math.PI / 2;
  addSkullPart(new T.BoxGeometry(0.48, 0.13, 0.04), dark, 0, -0.3, 0.28);
  for (let k = 0; k < 7; k++) {
    addSkullPart(new T.BoxGeometry(0.055, 0.105, 0.065), bone, (k - 3) * 0.068, -0.24, 0.32);
    addSkullPart(new T.BoxGeometry(0.055, 0.08, 0.065), bone, (k - 3) * 0.068, -0.38, 0.31);
  }
  obstacles.push({ p: skullRoot.position.clone(), r: 0.7 });

  for (const side of [-1, 1]) {
    const x = side * 3.9;
    const y = groundY(x, -1.25);
    addLimb([x, y, -1.25], [x - side * 0.4, y + 1.5, -1.35], 0.14);
    addLimb([x - side * 0.4, y + 1.5, -1.35], [x + side * 0.2, y + 2.6, -1.55], 0.09);
    addLimb([x - side * 0.35, y + 1.4, -1.35], [x - side * 1.2, y + 1.95, -1.3], 0.075);
    addLimb([x - side * 1.2, y + 1.95, -1.3], [x - side * 1.4, y + 2.5, -1.4], 0.035);
  }

  // Low haunted lantern on a pedestal, set behind the foreground ornaments.
  const lx = -0.65;
  const lz = 1.25;
  const ly = groundY(lx, lz);
  addMesh(group, new T.CylinderGeometry(0.25, 0.32, 0.15, 8), stone, lx, ly + 0.075, lz);
  addMesh(group, new T.CylinderGeometry(0.2, 0.22, 0.52, 6), glow, lx, ly + 0.4, lz);
  for (let k = 0; k < 6; k++) {
    const a = (k * Math.PI) / 3;
    addMesh(group, new T.BoxGeometry(0.035, 0.57, 0.035), dark, lx + Math.cos(a) * 0.205, ly + 0.4, lz + Math.sin(a) * 0.205);
  }
  addMesh(group, new T.ConeGeometry(0.32, 0.28, 6), dark, lx, ly + 0.8, lz);
  obstacles.push({ p: new T.Vector3(lx, ly + 0.4, lz), r: 0.3 });

  function shouldClearPlant(x, z) {
    return HALLOWEEN_CLEARING_ZONES.some(([cx, cz, r]) => Math.hypot(x - cx, z - cz) < r + 0.45);
  }

  function getSnapshot() {
    return {
      halloweenVisible: group.visible,
    };
  }

  return { group, obstacles, shouldClearPlant, update: null, getSnapshot };
}
