import * as T from './three.module.js';
import { buildChristmasScenery } from './theme-christmas.js';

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

const RAINBOW_COLORS = [0xef4657, 0xff943b, 0xffda55, 0x43c987, 0x4998f0, 0xa775e8];

const PRIDE_GLYPHS = [
  '11110/10001/10001/11110/10000/10000/10000',
  '11110/10001/10001/11110/10100/10010/10001',
  '111/010/010/010/010/010/111',
  '11110/10001/10001/10001/10001/10001/11110',
  '11111/10000/10000/11110/10000/10000/11111',
];

function createLightingRig(scene) {
  const ambient = new T.HemisphereLight(0xcadfff, 0x101f51, 1.75);
  scene.add(ambient);

  const sun = new T.DirectionalLight(0xe7f3ff, 3.6);
  sun.position.set(0, 10, 0);
  sun.target.position.set(0, 0, 0);
  scene.add(sun.target);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, {
    left: -7,
    right: 7,
    top: 7,
    bottom: -7,
    near: 0.1,
    far: 25,
  });
  sun.shadow.bias = -0.0005;
  scene.add(sun);

  const rim = new T.DirectionalLight(0x4865ff, 1.7);
  rim.position.set(3.5, 9, -0.8);
  scene.add(rim);

  const aquaFill = new T.DirectionalLight(0x69e8eb, 0.85);
  aquaFill.position.set(-3.5, 9, 0.8);
  scene.add(aquaFill);

  const violetFill = new T.DirectionalLight(0xb8a0ff, 0.65);
  violetFill.position.set(0, 9, 1.2);
  scene.add(violetFill);

  return Object.freeze({ ambient, sun, rim, aquaFill, violetFill });
}

function addMesh(parent, geo, mat, x, y, z, receiveShadow = false) {
  const m = new T.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  if (receiveShadow) m.receiveShadow = true;
  parent.add(m);
  return m;
}

function buildHalloweenScenery(root, groundY) {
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

  return { group, obstacles };
}

function buildPrideScenery(root, groundY) {
  const pride = new T.Group();
  pride.name = 'pride-scenery';
  pride.visible = false;
  root.add(pride);

  const obstacles = [];
  const ceramic = RAINBOW_COLORS.map(
    color => new T.MeshStandardMaterial({ color, roughness: 0.38, metalness: 0.08 })
  );
  const pearl = new T.MeshStandardMaterial({ color: 0xe8e9f4, roughness: 0.65 });

  // Ceramic rainbow bridge: open archway, individually bounded collision segments.
  const bridgeX = -1.65;
  const bridgeZ = 1.05;
  const bridgeY = Math.max(groundY(-3.2, bridgeZ), groundY(-0.1, bridgeZ)) + 0.12;
  for (let band = 0; band < 6; band++) {
    const radius = 1.5 - band * 0.105;
    const points = [];
    for (let i = 0; i <= 48; i++) {
      const a = (i / 48) * Math.PI;
      points.push(new T.Vector3(bridgeX + Math.cos(a) * radius, bridgeY + Math.sin(a) * radius, bridgeZ));
    }
    addMesh(pride, new T.TubeGeometry(new T.CatmullRomCurve3(points), 64, 0.052, 10, false), ceramic[band], 0, 0, 0, true);
  }
  for (let i = 0; i <= 16; i++) {
    const a = (i / 16) * Math.PI;
    obstacles.push({
      p: new T.Vector3(bridgeX + Math.cos(a) * 1.24, bridgeY + Math.sin(a) * 1.24, bridgeZ),
      r: 0.32,
    });
  }
  for (const side of [-1, 1]) {
    const x = bridgeX + side * 1.25;
    const ground = groundY(x, bridgeZ);
    const height = Math.max(0.15, bridgeY - ground + 0.08);
    addMesh(pride, new T.BoxGeometry(0.82, height, 0.65), pearl, x, ground + height / 2 - 0.04, bridgeZ, true);
  }

  // Low rainbow pebble garden follows the foreground edge, leaving the center open.
  for (let i = 0; i < 36; i++) {
    const x = -4.2 + i * 0.24;
    const z = 1.95 + Math.sin(i * 1.8) * 0.13;
    const y = groundY(x, z);
    const pebble = addMesh(
      pride,
      new T.SphereGeometry(0.07 + (i % 3) * 0.018, 12, 8),
      ceramic[Math.floor(i / 6)],
      x,
      y + 0.045,
      z,
      true
    );
    pebble.scale.set(1.3, 0.65, 1);
  }

  // Six gently curved ceramic reeds on the right, below the main swimming zone.
  for (let i = 0; i < 6; i++) {
    const x = 1.45 + i * 0.34;
    const z = 1.2;
    const y = groundY(x, z);
    const h = 0.5 + Math.sin((i / 5) * Math.PI) * 0.55;
    const curve = new T.CatmullRomCurve3([
      new T.Vector3(x, y, z),
      new T.Vector3(x - 0.08, y + h * 0.55, z),
      new T.Vector3(x + 0.08, y + h, z),
    ]);
    addMesh(pride, new T.TubeGeometry(curve, 16, 0.065, 8, false), ceramic[i], 0, 0, 0, true);
    addMesh(pride, new T.SphereGeometry(0.105, 16, 12), ceramic[i], x + 0.08, y + h, z, true);
    obstacles.push({ p: new T.Vector3(x, y + h * 0.5, z), r: h * 0.5 + 0.09 });
  }

  // Anchored balloon garlands frame the rear corners without a solid backdrop.
  const partyColors = [...RAINBOW_COLORS, 0xf2b5ce, 0xf4f3ed, 0x9cd7f4, 0x80513c, 0x22232d];
  const balloonMats = partyColors.map(
    color => new T.MeshStandardMaterial({ color, roughness: 0.21, metalness: 0.12 })
  );
  const balloonGeo = new T.SphereGeometry(1, 20, 14);
  const archGround = Math.max(groundY(-4, -1.45), groundY(4, -1.45));
  for (let i = 0; i <= 40; i++) {
    const t = (i / 40) * Math.PI;
    const x = -4 * Math.cos(t);
    const y = archGround + 0.3 + 3.35 * Math.sin(t);
    const normal = new T.Vector3(-Math.cos(t), Math.sin(t), 0);
    const side = i <= 20 ? -1 : 1;
    const row = Math.min(8, Math.floor((Math.min(i, 40 - i) / 20) * 9));
    const colorIndex = row < 6 ? row : side < 0 ? row : row + 2;
    for (let j = 0; j < 3; j++) {
      const offset = (j - 1) * 0.18;
      const radius = 0.205 + ((i + j * 3) % 4) * 0.012;
      const balloon = addMesh(
        pride,
        balloonGeo,
        balloonMats[colorIndex],
        x + normal.x * offset,
        y + normal.y * offset,
        -1.45 + (j % 2) * 0.19,
        true
      );
      balloon.scale.set(radius, radius * 1.1, radius);
      balloon.rotation.z = -t * 0.15;
    }
    if (i % 2 === 0) {
      obstacles.push({ p: new T.Vector3(x, y, -1.36), r: 0.41 });
    }
  }

  // A gently sagging white cord carries ten six-stripe luminous flags.
  const cordPoints = [];
  for (let i = 0; i <= 40; i++) {
    const x = -4.15 + (i / 40) * 8.3;
    cordPoints.push(new T.Vector3(x, 3.94 - 0.28 * (1 - (x / 4.15) ** 2), -0.95));
  }
  addMesh(pride, new T.TubeGeometry(new T.CatmullRomCurve3(cordPoints), 64, 0.014, 6, false), pearl, 0, 0, 0, true);

  const flags = [];
  const flagMats = RAINBOW_COLORS.map(
    color =>
      new T.MeshStandardMaterial({
        color,
        emissive: color,
        emissiveIntensity: 0.28,
        roughness: 0.55,
        side: T.DoubleSide,
      })
  );
  for (let i = 0; i < 10; i++) {
    const x = -3.8 + (i * 7.6) / 9;
    const y = 3.94 - 0.28 * (1 - (x / 4.15) ** 2);
    const flag = new T.Group();
    flag.name = 'pride-flag';
    flag.position.set(x, y, -0.95);
    pride.add(flag);
    flags.push(flag);
    for (let stripe = 0; stripe < 6; stripe++) {
      const m = new T.Mesh(new T.BoxGeometry(0.36, 0.046, 0.018), flagMats[stripe]);
      m.position.set(0, -0.07 - stripe * 0.046, 0);
      flag.add(m);
    }
    addMesh(pride, new T.SphereGeometry(0.035, 10, 8), flagMats[i % 6], x, y - 0.025, -0.95, true);
  }

  // Solid freestanding letter blocks, with open counters in P, R and D.
  let letterX = 0.65;
  const signZ = 1.92;
  const signY = groundY(2, signZ) + 0.12;
  addMesh(pride, new T.BoxGeometry(3.05, 0.12, 0.32), pearl, 2.05, signY - 0.06, signZ, true);
  PRIDE_GLYPHS.forEach((glyph, index) => {
    const rows = glyph.split('/');
    for (let row = 0; row < 7; row++) {
      for (let col = 0; col < rows[row].length; col++) {
        if (rows[row][col] === '1') {
          addMesh(
            pride,
            new T.BoxGeometry(0.098, 0.098, 0.13),
            ceramic[index],
            letterX + col * 0.098,
            signY + (6 - row) * 0.098 + 0.05,
            signZ,
            true
          );
        }
      }
    }
    letterX += (rows[0].length + 1) * 0.098;
  });
  obstacles.push({ p: new T.Vector3(2, signY + 0.35, signZ), r: 0.48 });

  const heart = new T.Shape();
  heart.moveTo(0, -0.22);
  heart.bezierCurveTo(-0.55, 0.12, -0.18, 0.42, 0, 0.2);
  heart.bezierCurveTo(0.18, 0.42, 0.55, 0.12, 0, -0.22);
  for (const [x, z, color] of [
    [3.85, 1.8, 0xf2a7c9],
    [0.3, 1.9, 0xa2dfff],
    [-3.8, 1.75, 0xbe9af3],
  ]) {
    const m = addMesh(
      pride,
      new T.ExtrudeGeometry(heart, {
        depth: 0.09,
        bevelEnabled: true,
        bevelSegments: 2,
        steps: 1,
        bevelSize: 0.025,
        bevelThickness: 0.025,
      }),
      new T.MeshStandardMaterial({ color, roughness: 0.35 }),
      x,
      groundY(x, z) + 0.3,
      z,
      true
    );
    m.rotation.z = x * 0.035;
  }

  return { pride, obstacles, flags };
}

function isInHalloweenClearing(pos) {
  return HALLOWEEN_CLEARING_ZONES.some(([x, z, r]) => Math.hypot(pos.x - x, pos.z - z) < r + 0.45);
}

function isInPrideClearing(pos) {
  return (
    (pos.x > -3.55 && pos.x < 0.25 && Math.abs(pos.z - 1.05) < 0.45) ||
    (pos.x > 0.2 && pos.x < 4.3 && pos.z > 1.55) ||
    (pos.x > 1.1 && pos.x < 3.6 && Math.abs(pos.z - 1.2) < 0.4) ||
    pos.z < -0.95 ||
    (pos.x > -3.6 && pos.x < 0.4 && pos.z > 0.45 && pos.z < 1.55)
  );
}

function collectPlantClearings(classicPlants, shouldClearChristmasPlant = () => false) {
  const halloweenClearings = [];
  const prideClearings = [];
  const christmasClearings = [];
  const tmp = new T.Matrix4();
  const pos = new T.Vector3();

  for (const plant of classicPlants) {
    if (!plant?.isInstancedMesh) continue;
    for (let i = 0; i < plant.count; i++) {
      plant.getMatrixAt(i, tmp);
      pos.setFromMatrixPosition(tmp);
      if (isInHalloweenClearing(pos)) {
        halloweenClearings.push({ plant, i, matrix: tmp.clone() });
      }
      if (isInPrideClearing(pos)) {
        prideClearings.push({ plant, i, matrix: tmp.clone() });
      }
      if (shouldClearChristmasPlant(pos.x, pos.z)) {
        christmasClearings.push({ plant, i, matrix: tmp.clone() });
      }
    }
  }

  return { halloweenClearings, prideClearings, christmasClearings };
}

export function createThemes({
  scene,
  root,
  tankEnvironment,
  waterMaterial,
  classicDecor = [],
  classicPlants = [],
  landscapeRocks = [],
  onExposureChange = () => {},
}) {
  const groundY = (x, z) => tankEnvironment.getGroundY(x, z);
  const lights = createLightingRig(scene);
  const { ambient, sun, rim, aquaFill, violetFill } = lights;

  const { group, obstacles: halloweenObstacles } = buildHalloweenScenery(root, groundY);
  const { pride, obstacles: prideObstacles, flags } = buildPrideScenery(root, groundY);
  const christmas = buildChristmasScenery(root, groundY);

  const classicObstacles = tankEnvironment.getObstacles();
  const decorVisibility = classicDecor.map(o => o.visible);
  const plantVisibility = classicPlants.map(p => p.visible);
  const classicPlantSet = new Set(classicPlants);

  const savedColors = [];
  root.traverse(o => {
    if (
      o.isMesh &&
      !group.getObjectById(o.id) &&
      !christmas.group.getObjectById(o.id) &&
      o.material?.color
    ) {
      savedColors.push([o.material, o.material.color.clone()]);
    }
  });
  const waterBaseColor = waterMaterial?.color ? waterMaterial.color.clone() : null;

  const { halloweenClearings, prideClearings, christmasClearings } = collectPlantClearings(
    classicPlants,
    christmas.shouldClearPlant
  );
  const zeroMatrix = new T.Matrix4().makeScale(0, 0, 0);

  function updatePrideFlags(elapsed) {
    for (let i = 0; i < flags.length; i++) {
      flags[i].rotation.x = Math.sin(elapsed * 0.85 + i * 0.6) * 0.09;
      flags[i].rotation.z = Math.sin(elapsed * 0.65 + i * 0.45) * 0.035;
    }
  }

  const themeConfigs = {
    classic: {
      group: null,
      clearings: [],
      obstacles: classicObstacles,
      waterTint: null,
      rimColor: 0xbacfff,
      violetFillColor: 0xe3edff,
      update: null,
    },
    halloween: {
      group,
      clearings: halloweenClearings,
      obstacles: halloweenObstacles,
      waterTint: 0x8871bb,
      rimColor: 0xc8b4ff,
      violetFillColor: 0xffe0bf,
      update: null,
    },
    pride: {
      group: pride,
      clearings: prideClearings,
      obstacles: prideObstacles,
      waterTint: 0xb4ddeb,
      rimColor: 0xd8b8ff,
      violetFillColor: 0xe3edff,
      update: updatePrideFlags,
    },
    christmas: {
      group: christmas.group,
      clearings: christmasClearings,
      obstacles: christmas.obstacles,
      waterTint: 0x7cb8d8,
      rimColor: 0x9fd2ff,
      violetFillColor: 0xffe0a8,
      update: christmas.update,
    },
  };

  let current = 'classic';
  let night = false;
  let lightColor = 'white';
  let brightness = 1;
  let exposure = 1.35;

  function getLightingState() {
    return {
      night,
      color: lightColor,
      brightness,
      exposure,
      intensities: {
        ambient: ambient.intensity,
        sun: sun.intensity,
        rim: rim.intensity,
        aquaFill: aquaFill.intensity,
        violetFill: violetFill.intensity,
      },
      colors: {
        ambient: ambient.color.getHex(),
        sun: sun.color.getHex(),
        rim: rim.color.getHex(),
        aquaFill: aquaFill.color.getHex(),
        violetFill: violetFill.color.getHex(),
      },
    };
  }

  function getScenerySnapshot({ includeGeometryChecks = false } = {}) {
    let prideGeometryFinite = null;
    if (includeGeometryChecks) {
      prideGeometryFinite = true;
      pride.traverse(o => {
        const p = o.geometry?.attributes?.position;
        if (p && !p.array.every(Number.isFinite)) prideGeometryFinite = false;
      });
    }
    return {
      halloweenVisible: group.visible,
      prideVisible: pride.visible,
      prideFlagCount: flags.length,
      prideFlagAngles: flags.map(f => f.rotation.x),
      prideGeometryFinite,
      ...christmas.getSnapshot({ includeGeometryChecks }),
    };
  }

  function applyLighting() {
    const dim = (night ? 0.55 : 1) * brightness;
    const themeConfig = themeConfigs[current];
    ambient.color.set(0xe1ecff);
    ambient.groundColor.set(0x65718b);
    ambient.intensity = 2.5 * dim;
    sun.color.set(0xf2f7ff);
    sun.intensity = 3.8 * dim;
    rim.color.set(themeConfig.rimColor);
    rim.intensity = 1.05 * dim;
    aquaFill.color.set(0xd3f4ff);
    aquaFill.intensity = 1.05 * dim;
    violetFill.color.set(themeConfig.violetFillColor);
    violetFill.intensity = 0.7 * dim;

    if (lightColor === 'blue') {
      sun.color.set(0x89bcff);
      ambient.color.set(0x9cbfff);
      rim.color.set(0x376aff);
      aquaFill.color.set(0x73d7ff);
      violetFill.color.set(0x9bafff);
    }
  }

  function setLighting({ night: nextNight, color, brightness: nextBrightness } = {}) {
    if (nextNight !== undefined) {
      night = Boolean(nextNight);
    }
    if (color !== undefined) {
      lightColor = color === 'blue' ? 'blue' : 'white';
    }
    if (nextBrightness !== undefined) {
      brightness = Math.max(0, Math.min(2, Number(nextBrightness) || 0));
    }

    const nextExposure = night ? 1 : 1.35;
    if (nextExposure !== exposure) {
      exposure = nextExposure;
      onExposureChange(exposure);
    }

    applyLighting();
    return getLightingState();
  }

  function update(elapsed) {
    themeConfigs[current].update?.(elapsed);
  }

  function apply(value) {
    current = Object.hasOwn(themeConfigs, value) ? value : 'classic';
    const themeConfig = themeConfigs[current];
    for (const [key, cfg] of Object.entries(themeConfigs)) {
      if (cfg.group) cfg.group.visible = key === current;
    }
    const special = current !== 'classic';

    for (const rock of landscapeRocks) {
      rock.visible = !special;
    }

    for (const entry of [...halloweenClearings, ...prideClearings, ...christmasClearings]) {
      entry.plant.setMatrixAt(entry.i, entry.matrix);
      entry.plant.instanceMatrix.needsUpdate = true;
    }
    for (const entry of themeConfig.clearings) {
      entry.plant.setMatrixAt(entry.i, zeroMatrix);
      entry.plant.instanceMatrix.needsUpdate = true;
    }

    classicPlants.forEach((plant, i) => {
      if (plant.parent !== root) root.add(plant);
      plant.visible = plantVisibility[i];
    });

    classicDecor.forEach((o, i) => {
      if (classicPlantSet.has(o)) return;
      if (special) {
        root.remove(o);
        o.visible = false;
      } else {
        if (o.parent !== root) root.add(o);
        o.visible = decorVisibility[i];
      }
    });

    tankEnvironment.setObstacles(themeConfig.obstacles);

    for (const [m, c] of savedColors) {
      m.color.copy(c);
    }
    if (waterBaseColor) {
      waterMaterial.color.copy(waterBaseColor);
    }
    if (themeConfig.waterTint !== null && waterMaterial?.color) {
      waterMaterial.color.set(themeConfig.waterTint);
    }

    applyLighting();
    return current;
  }

  return {
    apply,
    update,
    setLighting,
    getLightingState,
    getScenerySnapshot,
    get current() {
      return current;
    },
  };
}
