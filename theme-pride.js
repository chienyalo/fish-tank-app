import * as T from './three.module.js';

const RAINBOW_COLORS = [0xef4657, 0xff943b, 0xffda55, 0x43c987, 0x4998f0, 0xa775e8];

const PRIDE_GLYPHS = [
  '11110/10001/10001/11110/10000/10000/10000',
  '11110/10001/10001/11110/10100/10010/10001',
  '111/010/010/010/010/010/111',
  '11110/10001/10001/10001/10001/10001/11110',
  '11111/10000/10000/11110/10000/10000/11111',
];

function addMesh(parent, geo, mat, x, y, z, receiveShadow = false) {
  const m = new T.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  if (receiveShadow) m.receiveShadow = true;
  parent.add(m);
  return m;
}

export function buildPrideScenery(root, groundY) {
  const group = new T.Group();
  group.name = 'pride-scenery';
  group.visible = false;
  root.add(group);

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
    addMesh(group, new T.TubeGeometry(new T.CatmullRomCurve3(points), 64, 0.052, 10, false), ceramic[band], 0, 0, 0, true);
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
    addMesh(group, new T.BoxGeometry(0.82, height, 0.65), pearl, x, ground + height / 2 - 0.04, bridgeZ, true);
  }

  // Low rainbow pebble garden follows the foreground edge, leaving the center open.
  for (let i = 0; i < 36; i++) {
    const x = -4.2 + i * 0.24;
    const z = 1.95 + Math.sin(i * 1.8) * 0.13;
    const y = groundY(x, z);
    const pebble = addMesh(
      group,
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
    addMesh(group, new T.TubeGeometry(curve, 16, 0.065, 8, false), ceramic[i], 0, 0, 0, true);
    addMesh(group, new T.SphereGeometry(0.105, 16, 12), ceramic[i], x + 0.08, y + h, z, true);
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
        group,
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
  addMesh(group, new T.TubeGeometry(new T.CatmullRomCurve3(cordPoints), 64, 0.014, 6, false), pearl, 0, 0, 0, true);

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
    group.add(flag);
    flags.push(flag);
    for (let stripe = 0; stripe < 6; stripe++) {
      const m = new T.Mesh(new T.BoxGeometry(0.36, 0.046, 0.018), flagMats[stripe]);
      m.position.set(0, -0.07 - stripe * 0.046, 0);
      flag.add(m);
    }
    addMesh(group, new T.SphereGeometry(0.035, 10, 8), flagMats[i % 6], x, y - 0.025, -0.95, true);
  }

  // Solid freestanding letter blocks, with open counters in P, R and D.
  let letterX = 0.65;
  const signZ = 1.92;
  const signY = groundY(2, signZ) + 0.12;
  addMesh(group, new T.BoxGeometry(3.05, 0.12, 0.32), pearl, 2.05, signY - 0.06, signZ, true);
  PRIDE_GLYPHS.forEach((glyph, index) => {
    const rows = glyph.split('/');
    for (let row = 0; row < 7; row++) {
      for (let col = 0; col < rows[row].length; col++) {
        if (rows[row][col] === '1') {
          addMesh(
            group,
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
      group,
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

  function shouldClearPlant(x, z) {
    return (
      (x > -3.55 && x < 0.25 && Math.abs(z - 1.05) < 0.45) ||
      (x > 0.2 && x < 4.3 && z > 1.55) ||
      (x > 1.1 && x < 3.6 && Math.abs(z - 1.2) < 0.4) ||
      z < -0.95 ||
      (x > -3.6 && x < 0.4 && z > 0.45 && z < 1.55)
    );
  }

  function update(elapsed) {
    for (let i = 0; i < flags.length; i++) {
      flags[i].rotation.x = Math.sin(elapsed * 0.85 + i * 0.6) * 0.09;
      flags[i].rotation.z = Math.sin(elapsed * 0.65 + i * 0.45) * 0.035;
    }
  }

  function getSnapshot({ includeGeometryChecks = false } = {}) {
    let prideGeometryFinite = null;
    if (includeGeometryChecks) {
      prideGeometryFinite = true;
      group.traverse(o => {
        const p = o.geometry?.attributes?.position;
        if (p && !p.array.every(Number.isFinite)) prideGeometryFinite = false;
      });
    }
    return {
      prideVisible: group.visible,
      prideFlagCount: flags.length,
      prideFlagAngles: flags.map(f => f.rotation.x),
      prideGeometryFinite,
    };
  }

  return { group, obstacles, shouldClearPlant, update, getSnapshot };
}
