import * as T from './three.module.js';

const CHRISTMAS_PROPS = {
  tree: { x: -2.8, z: 0.85, clearRadius: 1.05 },
  snowman: { x: 2.85, z: 0.95, clearRadius: 0.85 },
  leftGiftCluster: { x: 2.15, z: 1.25, clearRadius: 0.85 },
  rightGift: { x: 3.48, z: 1.28, clearRadius: 0.55 },
  leftCane: { x: -3.85, z: 1.75, clearRadius: 0.35 },
  rightCane: { x: 3.85, z: 1.7, clearRadius: 0.35 },
};

const CHRISTMAS_CLEARING_ZONES = Object.values(CHRISTMAS_PROPS).map(({ x, z, clearRadius }) => [
  x,
  z,
  clearRadius,
]);

const ORNAMENT_COLORS = [0xd92b3a, 0xf5c542, 0xfff4d8, 0x2fa866];

function garlandY(x) {
  return 3.85 - 0.32 * (1 - (x / 4.15) ** 2);
}

function cubicBlink(elapsed, speed, phase) {
  const wave = 0.5 + 0.5 * Math.sin(elapsed * speed + phase);
  return wave * wave * wave;
}

function createRadialGlowTexture(size = 64) {
  const data = new Uint8Array(size * size * 4);
  const half = (size - 1) / 2;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (x - half) / half;
      const dy = (y - half) / half;
      const d = Math.hypot(dx, dy);
      const falloff = d >= 1 ? 0 : Math.pow(1 - d, 2.8);
      const idx = (y * size + x) * 4;
      data[idx] = 255;
      data[idx + 1] = 255;
      data[idx + 2] = 255;
      data[idx + 3] = Math.round(falloff * 255);
    }
  }
  const tex = new T.DataTexture(data, size, size, T.RGBAFormat);
  tex.needsUpdate = true;
  return tex;
}

function addMesh(parent, geo, mat, x, y, z, receiveShadow = false) {
  const m = new T.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  if (receiveShadow) m.receiveShadow = true;
  parent.add(m);
  return m;
}

function createStarShape(outerRadius, innerRadius) {
  const shape = new T.Shape();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outerRadius : innerRadius;
    const angle = (i * Math.PI) / 5 + Math.PI / 2;
    const px = Math.cos(angle) * r;
    const py = Math.sin(angle) * r;
    if (i === 0) shape.moveTo(px, py);
    else shape.lineTo(px, py);
  }
  shape.closePath();
  return shape;
}

function buildChristmasTree(parent, groundY, obstacles, mats) {
  const { x, z } = CHRISTMAS_PROPS.tree;
  const baseY = groundY(x, z);
  const tree = new T.Group();
  tree.name = 'christmas-tree';
  tree.position.set(x, baseY, z);
  parent.add(tree);

  // Trunk
  addMesh(tree, new T.CylinderGeometry(0.12, 0.16, 0.45, 10), mats.trunk, 0, 0.22, 0, true);

  // 4 stacked conical pine tiers with subtle snowy rims and glossy ornaments
  const tiers = [
    { y: 0.72, radius: 0.86, height: 0.82, ornaments: 8 },
    { y: 1.26, radius: 0.69, height: 0.74, ornaments: 7 },
    { y: 1.74, radius: 0.51, height: 0.64, ornaments: 6 },
    { y: 2.16, radius: 0.33, height: 0.52, ornaments: 5 },
  ];

  const ornamentGeo = new T.SphereGeometry(0.055, 12, 8);
  let ornamentIndex = 0;

  for (let t = 0; t < tiers.length; t++) {
    const tier = tiers[t];
    addMesh(tree, new T.ConeGeometry(tier.radius, tier.height, 14), mats.pine, 0, tier.y, 0, true);

    // Subtle snowy rim around the base of each tier
    const rimY = tier.y - tier.height * 0.44;
    const snowRim = addMesh(
      tree,
      new T.TorusGeometry(tier.radius * 0.92, 0.032, 8, 20),
      mats.snow,
      0,
      rimY,
      0,
      true
    );
    snowRim.rotation.x = Math.PI / 2;

    // Glossy ornaments arranged around the tier
    const ringY = tier.y - tier.height * 0.22;
    const ringRadius = tier.radius * 0.78;
    for (let k = 0; k < tier.ornaments; k++) {
      const a = (k / tier.ornaments) * Math.PI * 2 + t * 0.55;
      addMesh(
        tree,
        ornamentGeo,
        mats.ornaments[ornamentIndex % mats.ornaments.length],
        Math.cos(a) * ringRadius,
        ringY + (k % 2 === 0 ? 0.04 : -0.03),
        Math.sin(a) * ringRadius
      );
      ornamentIndex++;
    }
  }

  // Glowing warm-gold 5-point star topper
  const starGeo = new T.ExtrudeGeometry(createStarShape(0.22, 0.095), {
    depth: 0.06,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: 0.015,
    bevelThickness: 0.015,
  });
  starGeo.center();
  const starMesh = addMesh(tree, starGeo, mats.star, 0, 2.54, 0);
  starMesh.name = 'christmas-star';
  const starHalo = new T.Sprite(mats.starHalo);
  starHalo.name = 'christmas-star-halo';
  starHalo.position.set(0, 2.54, 0);
  starHalo.scale.setScalar(0.85);
  tree.add(starHalo);

  obstacles.push({ p: new T.Vector3(x, baseY + 1.0, z), r: 0.82 });
  return { starMesh, starHalo };
}

function buildSnowman(parent, groundY, obstacles, mats) {
  const { x, z } = CHRISTMAS_PROPS.snowman;
  const baseY = groundY(x, z);
  const snowman = new T.Group();
  snowman.name = 'christmas-snowman';
  snowman.position.set(x, baseY, z);
  snowman.rotation.y = -0.25;
  parent.add(snowman);

  // Three stacked snow spheres
  addMesh(snowman, new T.SphereGeometry(0.42, 20, 14), mats.snow, 0, 0.38, 0, true);
  addMesh(snowman, new T.SphereGeometry(0.31, 18, 12), mats.snow, 0, 0.96, 0, true);
  addMesh(snowman, new T.SphereGeometry(0.22, 16, 12), mats.snow, 0, 1.4, 0, true);

  // Charcoal eyes and torso buttons
  const coalGeo = new T.SphereGeometry(0.032, 8, 6);
  addMesh(snowman, coalGeo, mats.charcoal, -0.075, 1.44, 0.19);
  addMesh(snowman, coalGeo, mats.charcoal, 0.075, 1.44, 0.19);
  for (let i = 0; i < 3; i++) {
    addMesh(snowman, coalGeo, mats.charcoal, 0, 0.82 + i * 0.12, 0.295 - Math.abs(i - 1) * 0.018);
  }

  // Orange carrot nose
  const nose = addMesh(snowman, new T.ConeGeometry(0.038, 0.22, 10), mats.carrot, 0, 1.38, 0.28);
  nose.rotation.x = Math.PI / 2;

  // Festive red scarf
  const scarfRing = addMesh(snowman, new T.TorusGeometry(0.23, 0.05, 10, 20), mats.red, 0, 1.2, 0);
  scarfRing.rotation.x = Math.PI / 2;
  const scarfTail = addMesh(snowman, new T.BoxGeometry(0.09, 0.34, 0.045), mats.red, 0.15, 1.03, 0.2);
  scarfTail.rotation.z = 0.24;

  // Dark top hat with festive red band
  addMesh(snowman, new T.CylinderGeometry(0.28, 0.28, 0.04, 18), mats.charcoal, 0, 1.6, 0);
  addMesh(snowman, new T.CylinderGeometry(0.18, 0.17, 0.26, 16), mats.charcoal, 0, 1.75, 0);
  addMesh(snowman, new T.CylinderGeometry(0.185, 0.18, 0.055, 16), mats.red, 0, 1.65, 0);

  obstacles.push({ p: new T.Vector3(x, baseY + 0.65, z), r: 0.56 });
}

function buildGiftBoxes(parent, groundY, obstacles, mats) {
  function addGift({ x, yOffset = 0, z, w, h, d, yaw, boxMat, ribbonMat }) {
    const gift = new T.Group();
    gift.position.set(x, groundY(x, z) + yOffset + h * 0.5, z);
    gift.rotation.y = yaw;
    parent.add(gift);

    addMesh(gift, new T.BoxGeometry(w, h, d), boxMat, 0, 0, 0, true);
    addMesh(gift, new T.BoxGeometry(w + 0.018, h + 0.018, Math.min(w, d) * 0.22), ribbonMat, 0, 0, 0);
    addMesh(gift, new T.BoxGeometry(Math.min(w, d) * 0.22, h + 0.018, d + 0.018), ribbonMat, 0, 0, 0);

    // Ribbon bow loops on top
    for (const side of [-1, 1]) {
      const loop = addMesh(
        gift,
        new T.TorusGeometry(0.055, 0.018, 8, 12),
        ribbonMat,
        side * 0.048,
        h * 0.5 + 0.04,
        0
      );
      loop.rotation.y = side * 0.4;
    }
  }

  const { leftGiftCluster, rightGift } = CHRISTMAS_PROPS;
  // Ground boxes + stacked mini gift box on the right side
  addGift({ x: 2.1, z: 1.15, w: 0.42, h: 0.34, d: 0.38, yaw: 0.18, boxMat: mats.red, ribbonMat: mats.gold });
  addGift({ x: 2.12, yOffset: 0.34, z: 1.15, w: 0.24, h: 0.2, d: 0.24, yaw: -0.25, boxMat: mats.pine, ribbonMat: mats.gold });
  addGift({ x: 2.28, z: 1.5, w: 0.34, h: 0.26, d: 0.32, yaw: -0.35, boxMat: mats.gold, ribbonMat: mats.red });
  addGift({ x: rightGift.x, z: rightGift.z, w: 0.36, h: 0.3, d: 0.34, yaw: 0.32, boxMat: mats.cream, ribbonMat: mats.red });

  obstacles.push({
    p: new T.Vector3(leftGiftCluster.x, groundY(leftGiftCluster.x, leftGiftCluster.z) + 0.28, leftGiftCluster.z),
    r: 0.48,
  });
  obstacles.push({
    p: new T.Vector3(rightGift.x, groundY(rightGift.x, rightGift.z) + 0.22, rightGift.z),
    r: 0.34,
  });
}

function buildCandyCanesAndPebbles(parent, groundY, obstacles, mats) {
  function addCandyCane(x, z, yaw, mirror) {
    const baseY = groundY(x, z);
    const cane = new T.Group();
    cane.position.set(x, baseY, z);
    cane.rotation.y = yaw;
    parent.add(cane);

    const s = mirror ? -1 : 1;
    const curve = new T.CatmullRomCurve3([
      new T.Vector3(0, 0.02, 0),
      new T.Vector3(0, 0.34, 0),
      new T.Vector3(0, 0.54, 0),
      new T.Vector3(s * 0.07, 0.64, 0),
      new T.Vector3(s * 0.16, 0.62, 0),
      new T.Vector3(s * 0.2, 0.52, 0),
    ]);

    // Alternating red and white tube segments for crisp stripes without canvas textures
    const stripeCount = 12;
    for (let i = 0; i < stripeCount; i++) {
      const t0 = i / stripeCount;
      const t1 = (i + 1) / stripeCount;
      const segPoints = [];
      for (let k = 0; k <= 4; k++) {
        segPoints.push(curve.getPoint(t0 + (t1 - t0) * (k / 4)));
      }
      const segCurve = new T.CatmullRomCurve3(segPoints);
      addMesh(
        cane,
        new T.TubeGeometry(segCurve, 6, 0.036, 10, false),
        i % 2 === 0 ? mats.red : mats.snow,
        0,
        0,
        0,
        true
      );
    }

    obstacles.push({ p: new T.Vector3(x, baseY + 0.25, z), r: 0.22 });
  }

  addCandyCane(CHRISTMAS_PROPS.leftCane.x, CHRISTMAS_PROPS.leftCane.z, 0.25, false);
  addCandyCane(CHRISTMAS_PROPS.rightCane.x, CHRISTMAS_PROPS.rightCane.z, -0.3, true);

  // Snowy white and ice-blue foreground pebbles on left and right, leaving center x ∈ [-1.2, 1.2] open
  const pebbleGeo = new T.SphereGeometry(1, 10, 7);
  const ranges = [
    { start: -4.2, end: -1.45, count: 11 },
    { start: 1.45, end: 4.2, count: 11 },
  ];
  let idx = 0;
  for (const range of ranges) {
    for (let i = 0; i < range.count; i++) {
      const t = i / (range.count - 1);
      const x = range.start + (range.end - range.start) * t;
      const z = 1.92 + Math.sin(idx * 1.9) * 0.12;
      const y = groundY(x, z);
      const r = 0.065 + (idx % 3) * 0.018;
      const pebble = addMesh(
        parent,
        pebbleGeo,
        idx % 2 === 0 ? mats.snow : mats.ice,
        x,
        y + r * 0.45,
        z,
        true
      );
      pebble.scale.set(r * 1.35, r * 0.62, r);
      idx++;
    }
  }
}

function buildFairyLightGarland(parent, mats) {
  const z = -1.15;
  const cordPoints = [];
  for (let i = 0; i <= 40; i++) {
    const x = -4.15 + (i / 40) * 8.3;
    cordPoints.push(new T.Vector3(x, garlandY(x), z));
  }
  addMesh(
    parent,
    new T.TubeGeometry(new T.CatmullRomCurve3(cordPoints), 64, 0.016, 6, false),
    mats.pine,
    0,
    0,
    0
  );

  const bulbCount = 14;
  const bulbColors = [0xffd25a, 0xff4d5a, 0x4be08a, 0x7fd4ff, 0xfff1c2];
  const socketGeo = new T.CylinderGeometry(0.018, 0.022, 0.04, 8);
  const bulbGeo = new T.SphereGeometry(0.042, 12, 8);
  const bulbs = [];

  for (let i = 0; i < bulbCount; i++) {
    const x = -3.85 + (i * 7.7) / (bulbCount - 1);
    const y = garlandY(x);
    const tint = bulbColors[i % bulbColors.length];

    const bulbGroup = new T.Group();
    bulbGroup.name = 'christmas-bulb';
    bulbGroup.position.set(x, y, z);
    parent.add(bulbGroup);

    const bulbMat = new T.MeshStandardMaterial({
      color: tint,
      emissive: tint,
      emissiveIntensity: 1.4,
      roughness: 0.2,
    });
    const haloMat = new T.SpriteMaterial({
      map: mats.glowTexture,
      color: tint,
      transparent: true,
      opacity: 0.4,
      blending: T.AdditiveBlending,
      depthWrite: false,
    });

    addMesh(bulbGroup, socketGeo, mats.pine, 0, -0.022, 0);
    addMesh(bulbGroup, bulbGeo, bulbMat, 0, -0.07, 0);
    const haloSprite = new T.Sprite(haloMat);
    haloSprite.position.set(0, -0.07, 0);
    haloSprite.scale.setScalar(0.36);
    bulbGroup.add(haloSprite);
    bulbs.push({
      group: bulbGroup,
      material: bulbMat,
      halo: haloSprite,
      haloMat,
      phase: i * 1.15,
      speed: 3.1 + (i % 3) * 0.55,
    });
  }

  return bulbs;
}

export function buildChristmasScenery(root, groundY) {
  const group = new T.Group();
  group.name = 'christmas-scenery';
  group.visible = false;
  root.add(group);

  const obstacles = [];

  const glowTexture = createRadialGlowTexture(64);
  const mats = {
    glowTexture,
    trunk: new T.MeshStandardMaterial({ color: 0x6b4423, roughness: 0.9 }),
    pine: new T.MeshStandardMaterial({ color: 0x1b5e36, roughness: 0.78 }),
    snow: new T.MeshStandardMaterial({ color: 0xf4f7fb, roughness: 0.55 }),
    ice: new T.MeshStandardMaterial({ color: 0xcbe7f8, roughness: 0.42 }),
    red: new T.MeshStandardMaterial({ color: 0xd92638, roughness: 0.35, metalness: 0.08 }),
    gold: new T.MeshStandardMaterial({ color: 0xf2c14e, roughness: 0.28, metalness: 0.35 }),
    cream: new T.MeshStandardMaterial({ color: 0xf8eedb, roughness: 0.48 }),
    charcoal: new T.MeshStandardMaterial({ color: 0x22242c, roughness: 0.85 }),
    carrot: new T.MeshStandardMaterial({ color: 0xf07824, roughness: 0.52 }),
    ornaments: ORNAMENT_COLORS.map(
      color =>
        new T.MeshStandardMaterial({
          color,
          emissive: color,
          emissiveIntensity: 0.65,
          roughness: 0.22,
          metalness: 0.28,
        })
    ),
    star: new T.MeshStandardMaterial({
      color: 0xffe680,
      emissive: 0xffd25a,
      emissiveIntensity: 1.35,
      roughness: 0.22,
      metalness: 0.3,
    }),
    starHalo: new T.SpriteMaterial({
      map: glowTexture,
      color: 0xffe28a,
      transparent: true,
      opacity: 0.42,
      blending: T.AdditiveBlending,
      depthWrite: false,
    }),
  };

  const { starMesh, starHalo } = buildChristmasTree(group, groundY, obstacles, mats);
  buildSnowman(group, groundY, obstacles, mats);
  buildGiftBoxes(group, groundY, obstacles, mats);
  buildCandyCanesAndPebbles(group, groundY, obstacles, mats);
  const bulbs = buildFairyLightGarland(group, mats);

  function shouldClearPlant(x, z) {
    return CHRISTMAS_CLEARING_ZONES.some(([cx, cz, r]) => Math.hypot(x - cx, z - cz) < r);
  }

  function update(elapsed) {
    const starPulse = 0.5 + 0.5 * Math.sin(elapsed * 2.6);
    mats.star.emissiveIntensity = 0.55 + starPulse * 1.65;
    starMesh.rotation.z = Math.sin(elapsed * 0.7) * 0.05;
    starHalo.scale.setScalar(0.65 + starPulse * 0.45);
    mats.starHalo.opacity = 0.16 + starPulse * 0.36;

    for (let i = 0; i < mats.ornaments.length; i++) {
      const blink = cubicBlink(elapsed, 3.4, i * 1.55);
      mats.ornaments[i].emissiveIntensity = 0.08 + blink * 1.65;
    }

    for (let i = 0; i < bulbs.length; i++) {
      const bulb = bulbs[i];
      const blink = cubicBlink(elapsed, bulb.speed, bulb.phase);
      bulb.material.emissiveIntensity = 0.06 + blink * 2.35;
      bulb.halo.scale.setScalar(0.18 + blink * 0.32);
      bulb.haloMat.opacity = 0.04 + blink * 0.52;
      bulb.group.rotation.x = Math.sin(elapsed * 0.8 + bulb.phase) * 0.08;
      bulb.group.rotation.z = Math.sin(elapsed * 0.6 + bulb.phase * 0.7) * 0.045;
    }
  }

  function getSnapshot({ includeGeometryChecks = false } = {}) {
    let christmasGeometryFinite = null;
    if (includeGeometryChecks) {
      christmasGeometryFinite = true;
      group.traverse(o => {
        const p = o.geometry?.attributes?.position;
        if (p && !p.array.every(Number.isFinite)) christmasGeometryFinite = false;
      });
    }
    return {
      christmasVisible: group.visible,
      christmasLightCount: bulbs.length,
      christmasLightGlows: bulbs.map(b => b.material.emissiveIntensity),
      christmasStarGlow: mats.star.emissiveIntensity,
      christmasGeometryFinite,
    };
  }

  return { group, obstacles, shouldClearPlant, update, getSnapshot };
}
