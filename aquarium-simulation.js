import { createReef } from './reef.js';
import { createGlassCatfish } from './glass-catfish.js';
import { createLoach } from './loach.js';
import { planShrimpRoute, shrimpBlocked, safeShrimpPosition } from './shrimp-navigation.js';
import { createCory } from './cory.js';
import { createPuffer } from './puffer.js';
import { createThemes } from './themes.js';
import * as T from './three.module.js';
import {
  METRES_PER_UNIT,
  swimmingFrequency,
  bodyWave,
  terminalSpeed,
  feedingProbability,
  clamp,
} from './biology.js';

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

export function createTankSimulation(options = {}) {
  const {
    seed: initialSeed = 223,
    random: customRandom,
    createCanvas: customCreateCanvas,
    onStatus = () => {},
    onExposureChange = () => {},
  } = options;

  let seed = (initialSeed >>> 0);
  const rand = typeof customRandom === 'function'
    ? customRandom
    : () => {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        return seed / 4294967296;
      };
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

  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(38, 1, 0.1, 100);
  const root = new T.Group();
  scene.add(root);

  const ambient = new T.HemisphereLight(0xcadfff, 0x101f51, 1.75);
  scene.add(ambient);
  const sun = new T.DirectionalLight(0xe7f3ff, 3.6);
  sun.position.set(0, 10, 0);
  sun.target.position.set(0, 0, 0);
  scene.add(sun.target);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, near: 0.1, far: 25 });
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

  const dummy = new T.Object3D();
  function box(w, h, d, m, x, y, z, parent = root) {
    const a = new T.Mesh(new T.BoxGeometry(w, h, d), m);
    a.position.set(x, y, z);
    parent.add(a);
    return a;
  }

  const earth = mat(0x15141a);
  const base = mat(0x19241e, { metalness: 0.4, roughness: 0.4 });
  box(10.32, 0.22, 5.32, base, 0, -0.18, 0);
  box(9.94, 0.3, 4.94, earth, 0, 0.05, 0);

  function terrainHeight(x, z) {
    const path = 0.15 + 0.36 * Math.sin(z * 0.8);
    const bank = 1 - Math.exp(-Math.pow((x - path) / 1.6, 4));
    return 0.23 + bank * (0.14 + 0.3 * Math.exp(-((z + 0.5) ** 2) / 2));
  }

  const terrainGeo = new T.PlaneGeometry(9.9, 4.9, 90, 45);
  terrainGeo.rotateX(-Math.PI / 2);
  const ta = terrainGeo.attributes.position;
  const colors = [];
  for (let i = 0; i < ta.count; i++) {
    const x = ta.getX(i);
    const z = ta.getZ(i);
    ta.setY(i, terrainHeight(x, z));
    const path = 0.15 + 0.36 * Math.sin(z * 0.8);
    const halfWidth = 0.48 + 0.23 * (z + 2.5);
    const side = clamp((Math.abs(x - path) - halfWidth) / 0.28, 0, 1);
    const color = new T.Color(0x25232a).lerp(new T.Color(0x15141a), side);
    color.multiplyScalar(0.95 + 0.05 * Math.sin(x * 24 + z * 29));
    colors.push(color.r, color.g, color.b);
  }
  terrainGeo.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  terrainGeo.computeVertexNormals();
  const terrainMesh = new T.Mesh(terrainGeo, mat(0xffffff, { vertexColors: true, roughness: 1 }));
  terrainMesh.receiveShadow = true;
  root.add(terrainMesh);

  const pebble = new T.InstancedMesh(new T.IcosahedronGeometry(0.013, 0), mat(0xffffff), 2600);
  for (let i = 0; i < 2600; i++) {
    const x = rng(-4.9, 4.9);
    const z = rng(-2.4, 2.4);
    const path = 0.15 + 0.36 * Math.sin(z * 0.8);
    const side = Math.abs(x - path) > 0.55 + 0.23 * (z + 2.5);
    dummy.position.set(x, terrainHeight(x, z) + 0.006, z);
    dummy.scale.set(rng(0.4, 2), rng(0.3, 1.1), rng(0.5, 2));
    dummy.rotation.set(rand() * 3, rand() * 3, rand() * 3);
    dummy.updateMatrix();
    pebble.setMatrixAt(i, dummy.matrix);
    pebble.setColorAt(i, new T.Color().setHSL(0.12, rng(0.1, 0.23), side ? rng(0.12, 0.25) : rng(0.5, 0.7)));
  }
  root.add(pebble);

  // Driftwood and branches
  const barkCanvas = makeCanvas(128, 64);
  const bc = barkCanvas.getContext('2d');
  bc.fillStyle = '#382a20';
  bc.fillRect(0, 0, 128, 64);
  for (let i = 0; i < 1800; i++) {
    bc.fillStyle = `hsl(28,26%,${rng(8, 28)}%)`;
    bc.fillRect(rand() * 128, rand() * 64, rng(1, 12), 1);
  }
  const bark = new T.CanvasTexture(barkCanvas);
  bark.magFilter = T.NearestFilter;
  bark.wrapS = bark.wrapT = T.RepeatWrapping;
  bark.repeat.set(5, 2);
  bark.colorSpace = T.SRGBColorSpace;

  const woodMat = mat(0xa58d6b, { map: bark, roughness: 0.95 });
  const obstacles = [];
  function branch(points, radius) {
    const curve = new T.CatmullRomCurve3(points.map(p => V(...p)));
    const tube = new T.TubeGeometry(curve, 32, radius, 11, false);
    const tp = tube.attributes.position;
    for (let j = 0; j <= 32; j++) {
      const center = curve.getPointAt(j / 32);
      for (let k = 0; k <= 11; k++) {
        const n = j * 12 + k;
        const point = V().fromBufferAttribute(tp, n).sub(center);
        const taper = (1 - (j / 32) * 0.5) * (1 + 0.2 * Math.sin(k * 2.3 + j * 0.18) + 0.07 * Math.sin(k * 5 + j));
        point.multiplyScalar(taper).add(center);
        tp.setXYZ(n, point.x, point.y, point.z);
      }
    }
    tube.computeVertexNormals();
    const mesh = new T.Mesh(tube, woodMat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    root.add(mesh);
    for (let i = 0; i <= 16; i++) {
      obstacles.push({
        p: curve.getPoint(i / 16),
        r: radius + 0.1,
        shrimpRadius: radius * (1 - (i / 16) * 0.5) * 1.15,
      });
    }
    return curve;
  }

  const trunk = branch([[-0.45, 0.6, -0.1], [-1.3, 1.2, -0.35], [-2.15, 2.0, -0.7], [-2.9, 2.8, -0.95], [-3.35, 3.25, -1.1]], 0.76);
  const rightWood = branch([[0.8, 0.48, 0.1], [1.7, 0.9, -0.3], [2.7, 1.5, -0.7], [3.7, 2.05, -1.0]], 0.48);
  branch([[-1.6, 1.4, -0.4], [-2.5, 2.35, -0.25], [-3.65, 2.95, -0.4]], 0.27);
  branch([[-1.0, 0.8, -0.2], [-2.3, 0.55, 0.3], [-3.6, 0.4, 0.55]], 0.25);
  branch([[1.6, 0.9, -0.3], [2.75, 1.15, 0.05], [4.05, 1.8, -0.2]], 0.18);
  branch([[-3.6, 0.33, 1.9], [-2.5, 0.47, 1.65], [-1.3, 0.65, 1.15], [-0.45, 0.55, 0.6]], 0.26);

  const rockCanvas = makeCanvas(128, 128);
  const rc = rockCanvas.getContext('2d');
  for (let i = 0; i < 128 * 128; i++) {
    const v = rng(45, 100);
    rc.fillStyle = `rgb(${v},${v * 0.99},${v * 0.88})`;
    rc.fillRect(i % 128, Math.floor(i / 128), 1, 1);
  }
  const rockTexture = new T.CanvasTexture(rockCanvas);
  rockTexture.colorSpace = T.SRGBColorSpace;
  const rockMaterial = mat(0xb8baad, { map: rockTexture, bumpMap: rockTexture, bumpScale: 0.06, roughness: 1 });
  const landscapeRocks = [];
  function rock(x, y, z, sx, sy, sz) {
    const geo = new T.IcosahedronGeometry(1, 2);
    const a = geo.attributes.position;
    for (let i = 0; i < a.count; i++) {
      const v = V().fromBufferAttribute(a, i);
      v.multiplyScalar(1 + 0.08 * Math.sin(v.x * 15 + v.z * 12) * Math.cos(v.y * 17));
      a.setXYZ(i, v.x, v.y, v.z);
    }
    geo.computeVertexNormals();
    const m = new T.Mesh(geo, rockMaterial);
    m.userData.landscapeRock = true;
    m.castShadow = true;
    m.receiveShadow = true;
    m.position.set(x, y, z);
    m.scale.set(sx, sy, sz);
    m.rotation.y = rng(-1, 1);
    root.add(m);
    landscapeRocks.push(m);
    obstacles.push({
      p: V(x, y, z),
      r: Math.max(sx, sy, sz) * 0.72,
      shrimpShape: { sx: sx * 1.05, sy: sy * 1.05, sz: sz * 1.05, yaw: m.rotation.y },
    });
  }

  rock(-3.25, 0.8, 1.05, 1.08, 0.82, 0.77);
  rock(-4.25, 0.47, 0.55, 0.6, 0.48, 0.7);
  rock(2.8, 0.76, 1.0, 1.25, 0.75, 0.88);
  rock(4.1, 0.4, 1.55, 0.62, 0.37, 0.55);
  rock(-1.45, 0.35, -0.35, 0.55, 0.3, 0.45);
  for (let i = 0; i < 45; i++) {
    const x = rng(-4.6, 4.6);
    const z = rng(-2.2, 2.2);
    if (Math.abs(x - (0.25 + 0.3 * Math.sin(z))) < 0.7 + Math.max(0, z) * 0.3) continue;
    rock(x, 0.25, z, rng(0.06, 0.18), rng(0.04, 0.12), rng(0.06, 0.16));
  }

  const moss = new T.InstancedMesh(new T.IcosahedronGeometry(0.045, 0), mat(0x649335), 230);
  for (let i = 0; i < 230; i++) {
    const p = (i % 2 ? trunk : rightWood).getPoint(rng(0.05, 0.65));
    dummy.position.copy(p).add(V(rng(-0.12, 0.12), rng(0.16, 0.38), rng(-0.12, 0.12)));
    dummy.rotation.set(rand() * 4, rand() * 4, rand() * 4);
    dummy.scale.set(rng(0.5, 1.4), rng(0.5, 1.1), rng(0.5, 1.3));
    dummy.updateMatrix();
    moss.setMatrixAt(i, dummy.matrix);
    moss.setColorAt(i, new T.Color().setHSL(rng(0.21, 0.28), 0.52, rng(0.18, 0.4)));
  }
  root.add(moss);

  const uniforms = { time: { value: 0 }, flow: { value: 0.4 } };
  function plantMat(color) {
    const m = mat(color, { side: T.DoubleSide, roughness: 0.72 });
    m.onBeforeCompile = s => {
      s.uniforms.uTime = uniforms.time;
      s.uniforms.uFlow = uniforms.flow;
      s.vertexShader = 'uniform float uTime; uniform float uFlow;\n' + s.vertexShader;
      s.vertexShader = s.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
vec4 wp=instanceMatrix*vec4(position,1.0);
float sway=sin(uTime*1.2+wp.x*1.5+wp.z*1.4)*0.018+sin(uTime*2.1+wp.z)*0.009;
transformed.x+=sway*(0.2+uFlow)*pow(max(wp.y,0.0),1.4);`
      );
    };
    return m;
  }

  const leafShape = new T.Shape();
  leafShape.moveTo(0, 0);
  leafShape.quadraticCurveTo(0.15, 0.18, 0, 0.46);
  leafShape.quadraticCurveTo(-0.15, 0.18, 0, 0);
  const leafGeo = new T.ShapeGeometry(leafShape, 3);
  const leaves = [];
  for (let i = 0; i < 120; i++) {
    const back = i < 80;
    const x = back ? rng(-4.65, 4.65) : (i % 2 ? -1 : 1) * rng(2.7, 4.5);
    const z = back ? rng(-2.3, -1.65) : rng(-0.9, 0.6);
    const height = back ? rng(1.7, 2.95) : rng(0.55, 1.35);
    for (let k = 0; k < 12; k++) {
      const y = 0.23 + (k / 12) * height;
      for (const side of [-1, 1]) {
        leaves.push({
          x: x + Math.sin(k * 0.3) * 0.08,
          y,
          z,
          rx: rng(-0.35, 0.35),
          ry: rand() * 6.28,
          rz: side * rng(0.7, 1.2),
          s: back ? rng(0.25, 0.45) : rng(0.4, 0.65),
          red: back ? i % 5 === 0 : true,
        });
      }
    }
  }
  function leafInstances(items, red) {
    const mesh = new T.InstancedMesh(leafGeo, plantMat(red ? 0xc64562 : 0x4e9a39), items.length);
    items.forEach((l, i) => {
      dummy.position.set(l.x, l.y, l.z);
      dummy.rotation.set(l.rx, l.ry, l.rz);
      dummy.scale.setScalar(l.s);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      mesh.setColorAt(i, new T.Color().setHSL(red ? rng(0.94, 0.99) : rng(0.22, 0.32), red ? 0.55 : 0.53, rng(0.36, 0.66)));
    });
    root.add(mesh);
  }
  leafInstances(leaves.filter(l => l.red), true);
  leafInstances(leaves.filter(l => !l.red), false);

  const grassGeo = new T.PlaneGeometry(0.055, 0.4, 1, 3);
  grassGeo.translate(0, 0.2, 0);
  const grass = new T.InstancedMesh(grassGeo, plantMat(0x79b547), 750);
  for (let i = 0; i < 750; i++) {
    let x, z;
    do {
      x = rng(-4.7, 4.7);
      z = rng(-2.3, 2.2);
    } while (Math.abs(x - (0.25 + 0.3 * Math.sin(z))) < 0.95 + Math.max(0, z) * 0.35);
    dummy.position.set(x, terrainHeight(x, z), z);
    dummy.rotation.set(rng(-0.3, 0.3), rand() * 6.28, rng(-0.4, 0.4));
    dummy.scale.set(rng(0.6, 1.7), rng(0.2, 0.7), 1);
    dummy.updateMatrix();
    grass.setMatrixAt(i, dummy.matrix);
    grass.setColorAt(i, new T.Color().setHSL(rng(0.2, 0.27), 0.6, rng(0.34, 0.66)));
  }
  root.add(grass);

  const tallgrass = new T.InstancedMesh(grassGeo, plantMat(0x568b36), 120);
  for (let i = 0; i < 120; i++) {
    dummy.position.set(rng(-4.5, 2), 0.23, rng(-2.25, -1.1));
    dummy.scale.set(rng(1, 2), rng(2, 5), 1);
    dummy.rotation.set(rng(-0.15, 0.15), rand() * 6.28, rng(-0.3, 0.3));
    dummy.updateMatrix();
    tallgrass.setMatrixAt(i, dummy.matrix);
  }
  root.add(tallgrass);

  const roots = new T.InstancedMesh(new T.CylinderGeometry(0.008, 0.003, 1, 3), plantMat(0x73934d), 35);
  for (let i = 0; i < 35; i++) {
    dummy.position.set(rng(-4.6, 4.6), 4.77 - rng(0.05, 0.3), rng(-2.3, -1.5));
    dummy.rotation.set(rng(-0.12, 0.12), 0, rng(-0.12, 0.12));
    dummy.scale.set(1, rng(0.2, 0.65), 1);
    dummy.updateMatrix();
    roots.setMatrixAt(i, dummy.matrix);
  }
  root.add(roots);

  const classicDecor = root.children.filter(o => o !== terrainMesh && o !== pebble).slice(2);

  // Substrate walls
  const soilVertices = [];
  const soilIndices = [];
  function soilEdge(x1, z1, x2, z2, steps) {
    for (let i = 0; i < steps; i++) {
      const a = i / steps;
      const b = (i + 1) / steps;
      const ax = x1 + (x2 - x1) * a;
      const az = z1 + (z2 - z1) * a;
      const bx = x1 + (x2 - x1) * b;
      const bz = z1 + (z2 - z1) * b;
      const n = soilVertices.length / 3;
      soilVertices.push(ax, -0.1, az, bx, -0.1, bz, bx, terrainHeight(bx, bz), bz, ax, terrainHeight(ax, az), az);
      soilIndices.push(n, n + 1, n + 2, n, n + 2, n + 3);
    }
  }
  soilEdge(-4.95, 2.45, 4.95, 2.45, 90);
  soilEdge(4.95, 2.45, 4.95, -2.45, 45);
  soilEdge(4.95, -2.45, -4.95, -2.45, 90);
  soilEdge(-4.95, -2.45, -4.95, 2.45, 45);
  const soilGeo = new T.BufferGeometry();
  soilGeo.setAttribute('position', new T.Float32BufferAttribute(soilVertices, 3));
  soilGeo.setIndex(soilIndices);
  soilGeo.computeVertexNormals();
  const soilWall = new T.Mesh(soilGeo, mat(0x19171d, { roughness: 1, side: T.DoubleSide }));
  soilWall.receiveShadow = true;
  root.add(soilWall);

  // Tank glass
  const edges = new T.LineSegments(
    new T.EdgesGeometry(new T.BoxGeometry(10, 5.12, 5)),
    new T.LineBasicMaterial({ color: 0x82baff, transparent: true, opacity: 0.42 })
  );
  edges.position.y = 2.56;
  root.add(edges);
  const glassMat = new T.MeshPhysicalMaterial({
    color: 0xb5dfd3,
    transparent: true,
    opacity: 0.045,
    roughness: 0.06,
    metalness: 0.08,
    side: T.DoubleSide,
    depthWrite: false,
  });
  for (const z of [-2.5, 2.5]) {
    const p = new T.Mesh(new T.PlaneGeometry(10, 5.12), glassMat);
    p.position.set(0, 2.56, z);
    root.add(p);
  }
  for (const x of [-5, 5]) {
    const p = new T.Mesh(new T.PlaneGeometry(5, 5.12), glassMat);
    p.rotation.y = Math.PI / 2;
    p.position.set(x, 2.56, 0);
    root.add(p);
  }
  const lineMat = new T.LineBasicMaterial({ color: 0xc5f1dc, transparent: true, opacity: 0.35 });
  const waterEdge = new T.LineSegments(new T.EdgesGeometry(new T.BoxGeometry(9.98, 0.015, 4.98)), lineMat);
  waterEdge.position.y = 4.97;
  waterEdge.visible = false;
  root.add(waterEdge);

  // Water surface height field
  const NX = 80;
  const NZ = 40;
  const DX = 10 / NX;
  const DZ = 5 / NZ;
  const waterY = 4.97;
  const heights = new Float32Array((NX + 1) * (NZ + 1));
  const velocity = new Float32Array(heights.length);
  const accel = new Float32Array(heights.length);
  const wg = new T.PlaneGeometry(10, 5, NX, NZ);
  wg.rotateX(-Math.PI / 2);
  const wm = new T.MeshPhongMaterial({
    color: 0x639ce8,
    transparent: true,
    opacity: 0.3,
    shininess: 160,
    specular: 0xcdeeff,
    side: T.DoubleSide,
    depthWrite: false,
  });
  const water = new T.Mesh(wg, wm);
  water.position.y = waterY;
  root.add(water);

  const perimeterGeo = new T.BufferGeometry();
  const perimeter = new Float32Array((2 * NX + 2 * NZ) * 3);
  perimeterGeo.setAttribute('position', new T.BufferAttribute(perimeter, 3));
  const surfaceLine = new T.LineLoop(
    perimeterGeo,
    new T.LineBasicMaterial({ color: 0x9adfff, transparent: true, opacity: 0.7 })
  );
  surfaceLine.position.y = waterY;
  root.add(surfaceLine);

  const slosh = { x: 0, z: 0, vx: 0, vz: 0 };
  const scare = { p: V(), strength: 0, global: false };
  let flow = 0.32;
  let time = 0;
  let paused = false;
  let night = false;
  let autoOrbit = false;
  let lightColor = 'white';
  let brightness = 1;
  let exposure = 1.35;
  let viewportHeight = 700;
  let statusMessage = '拖曳轉換視角，或撒下一小撮飼料，看看誰會先靠近。';

  function emitStatus(message) {
    statusMessage = message;
    onStatus(message);
  }

  function disturb(x, z, strength = 0.9, disturbOptions = {}) {
    for (let j = 1; j < NZ; j++) {
      for (let i = 1; i < NX; i++) {
        const dx = -5 + i * DX - x;
        const dz = -2.5 + j * DZ - z;
        velocity[j * (NX + 1) + i] += Math.exp(-(dx * dx + dz * dz) / 0.1) * strength;
      }
    }
    if (disturbOptions && disturbOptions.scare) {
      scare.p.set(x, waterY, z);
      scare.strength = typeof disturbOptions.scare === 'number' ? disturbOptions.scare : 0.6;
      scare.global = Boolean(disturbOptions.global);
    }
  }

  function waterStep(dt) {
    slosh.vx += (-7 * slosh.x - 1.35 * slosh.vx) * dt;
    slosh.vz += (-9 * slosh.z - 1.45 * slosh.vz) * dt;
    slosh.x += slosh.vx * dt;
    slosh.z += slosh.vz * dt;
    const stride = NX + 1;
    for (let j = 0; j <= NZ; j++) {
      for (let i = 0; i <= NX; i++) {
        const k = j * stride + i;
        const left = j * stride + Math.max(0, i - 1);
        const right = j * stride + Math.min(NX, i + 1);
        const up = Math.max(0, j - 1) * stride + i;
        const down = Math.min(NZ, j + 1) * stride + i;
        accel[k] =
          2.2 *
            ((heights[left] + heights[right] - 2 * heights[k]) / (DX * DX) +
              (heights[up] + heights[down] - 2 * heights[k]) / (DZ * DZ)) -
          0.85 * velocity[k];
      }
    }
    for (let k = 0; k < heights.length; k++) {
      velocity[k] += accel[k] * dt;
      heights[k] += velocity[k] * dt;
    }
  }

  function updateWaterMesh(t) {
    const p = wg.attributes.position;
    for (let k = 0; k < p.count; k++) {
      const x = p.getX(k);
      const z = p.getZ(k);
      p.setY(
        k,
        heights[k] +
          Math.tanh(slosh.x) * 0.22 * (x / 5) +
          Math.tanh(slosh.z) * 0.22 * (z / 2.5) +
          (0.006 + 0.014 * flow) * Math.sin(x * 2.5 + t * 1.4) * Math.cos(z * 3 - t * 0.9)
      );
    }
    p.needsUpdate = true;
    let at = 0;
    const edgePoint = k => {
      perimeter[at++] = p.getX(k);
      perimeter[at++] = p.getY(k);
      perimeter[at++] = p.getZ(k);
    };
    for (let i = 0; i < NX; i++) edgePoint(i);
    for (let j = 0; j < NZ; j++) edgePoint(j * (NX + 1) + NX);
    for (let i = NX; i > 0; i--) edgePoint(NZ * (NX + 1) + i);
    for (let j = NZ; j > 0; j--) edgePoint(j * (NX + 1));
    perimeterGeo.attributes.position.needsUpdate = true;
    wg.computeVertexNormals();
  }

  const caustic = new T.Mesh(
    new T.PlaneGeometry(9.8, 4.8),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { time: uniforms.time },
      vertexShader: 'varying vec2 vUv; void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader:
        'varying vec2 vUv; uniform float time; void main(){vec2 p=vUv*36.;float a=sin(p.x+sin(p.y+time*.6)*2.+time*.4);float b=sin(p.y+sin(p.x-time*.4)*2.);float c=pow(max(0.,1.-abs(a+b)),18.);gl_FragColor=vec4(.65,.88,.55,c*.14);}',
    })
  );
  caustic.rotation.x = -Math.PI / 2;
  caustic.position.y = 0.31;
  root.add(caustic);

  // Schooling fish species
  const species = [
    { id: 'lampeye', name: '女王藍眼燈', body: 0xc8d4c6, fin: 0xd4d9b2, scale: [0.57, 0.72], depth: 0.92, layer: 3.42, school: 0.3, cruise: 0.25 },
    { id: 'neon', name: '霓虹燈', body: 0xffffff, fin: 0xb0c9be, scale: [0.56, 0.68], depth: 1.04, layer: 2.25, school: 0.5, cruise: 0.28 },
    { id: 'redtail', name: '錫蘭紅尾燈', body: 0xeee6c7, fin: 0xf32720, scale: [0.68, 0.8], depth: 0.9, layer: 2.85, school: 0.1, cruise: 0.32 },
    { id: 'cardinal', name: '紅蓮燈', body: 0xffffff, fin: 0xd3e3df, scale: [0.72, 0.9], depth: 1.06, layer: 2.45, school: 0.55, cruise: 0.29 },
  ];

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

  const bodyMaterials = species.map((sp, i) => {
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
  const finMaterials = species.map((sp, i) =>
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
    const sp = species[spIndex];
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

  let residents = 'community';
  let feedKind = 'pellet';
  let reefMode = false;
  let savedFreshTheme = 'classic';
  const foods = [];
  const foodGeo = new T.IcosahedronGeometry(1, 1);
  const foodMat = mat(0xc49a62, { roughness: 0.95 });
  const sinkingMat = mat(0x87603b, { roughness: 1 });
  let eaten = 0;
  let mealId = 0;
  let nextFoodId = 1;
  let lastStatus = 0;

  function rockTank(dx, dy) {
    if (paused) return;
    if (Math.hypot(dx, dy) > 8) {
      scare.p.set(0, 2.5, 0);
      scare.strength = Math.max(scare.strength, 0.7);
      scare.global = true;
    }
    slosh.vx = clamp(slosh.vx + dx * 0.014, -1.8, 1.8);
    slosh.vz = clamp(slosh.vz + dy * 0.022, -1.8, 1.8);
  }

  const bloodwormMaterial = mat(0xffffff, { vertexColors: true, roughness: 0.32, metalness: 0 });
  function makeBloodwormGeometry() {
    const length = rng(0.065, 0.095);
    const bend = rng(0.018, 0.032);
    const phase = rng(0, Math.PI * 2);
    const waves = rand() < 0.5 ? 1 : 2;
    const curve = new T.CatmullRomCurve3(
      Array.from({ length: 7 }, (_, i) => {
        const t = i / 6;
        return V((t - 0.5) * length, Math.sin(t * Math.PI * waves + phase) * bend, Math.sin(t * Math.PI + phase) * bend * 0.45);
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

  function updateStatus(prefix = '') {
    const feeding =
      fishes.filter(f => f.g.visible && f.target).length +
      puffers.filter(p => p.g.visible && p.target).length;
    emitStatus(`${prefix ? prefix + ' · ' : ''}${feeding} 尾覓食 · ${foods.length} 顆剩餘 · 已吃 ${eaten} 顆`);
  }

  function feedAt(x, z) {
    if (paused) {
      emitStatus('先繼續播放，再來餵魚。');
      return false;
    }
    while (foods.length > 266) {
      const old = foods.shift();
      root.remove(old.m);
      if (old.kind === 'bloodworm') old.m.geometry.dispose();
      for (const f of fishes) if (f.target === old) f.target = null;
    }
    mealId++;
    for (let i = 0; i < (feedKind === 'bloodworm' ? 5 : 14); i++) {
      const diameterMM = rng(0.25, 0.55);
      const radius = diameterMM / 1000 / METRES_PER_UNIT / 2;
      const m = new T.Mesh(foodGeo, foodMat);
      m.scale.setScalar(radius);
      m.position.set(clamp(x + rng(-0.3, 0.3), -4.5, 4.5), waterY + rng(0.3, 0.65), clamp(z + rng(-0.3, 0.3), -2.1, 2.1));
      root.add(m);
      if (feedKind === 'bloodworm') {
        m.geometry = makeBloodwormGeometry();
        m.material = bloodwormMaterial;
        m.scale.setScalar(1);
        m.rotation.set(rand() * 3, rand() * 6, rand() * 3);
      }
      if (feedKind === 'sinking') {
        m.material = sinkingMat;
        m.scale.set(0.028, 0.012, 0.028);
      }
      foods.push({
        id: nextFoodId++,
        kind: feedKind,
        m,
        diameterMM,
        physicalRadius: radius,
        airborne: true,
        settled: false,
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
      });
    }
    for (const f of fishes) {
      f.mealInterest = rand();
      f.seenMeal = mealId;
      f.decisionAt = time + rng(0.3, 3.5) * (1.2 - f.boldness * 0.5);
    }
    updateStatus('已投食，可繼續點擊餵食');
    return true;
  }

  function updateFoodVisibility(heightOverride) {
    const height = Math.max(1, heightOverride ?? viewportHeight);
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

  const axis = V(1, 0, 0);
  const q = new T.Quaternion();
  const force = V();
  const delta = V();
  const repulsion = V();
  const align = V();
  const attraction = V();
  const direction = V();

  function chooseFood(f) {
    if (f.cooldown > 0 || f.hunger < 0.22 || f.stress > 0.6 || f.mealInterest > 0.35 + 0.55 * f.hunger) {
      f.target = null;
      return;
    }
    let best = null;
    let bestScore = -Infinity;
    for (const food of foods) {
      if (food.kind !== 'pellet' || food.airborne || food.m.position.y < 0.55) continue;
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

  function bendFish(f, dt) {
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

  // Shrimps
  const shrimps = [];
  const shrimpShells = [mat(0xe7b42e, { roughness: 0.35 }), mat(0x0876d9, { roughness: 0.3 }), mat(0xd6212f, { roughness: 0.4 })];
  const shrimpWhite = mat(0xf4eee0);
  const shrimpGold = mat(0xffe87c);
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
        const geo = new T.BufferGeometry().setFromPoints([V(0, 0, 0), V(-0.018, -0.025, side * 0.035), V(0.016, -0.06, side * 0.055)]);
        const leg = new T.Line(geo, new T.LineBasicMaterial({ color: kind === 1 ? 0x54a5ed : 0xd5bd8b }));
        leg.position.set(0.1 - j * 0.035, 0.066, side * 0.026);
        g.add(leg);
        legs.push(leg);
      }
      const curve = new T.QuadraticBezierCurve3(V(0.14, 0.08, side * 0.022), V(0.28, 0.1, side * 0.08), V(0.39, 0.075, side * 0.12));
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
    const p = safeShrimpPosition(
      { x: s.g.position.x, z: i % 2 ? 1.95 : s.g.position.z },
      obstacles,
      terrainHeight,
      shrimps.slice(0, i).map(o => o.g.position)
    );
    s.g.position.set(p.x, terrainHeight(p.x, p.z) + 0.012, p.z);
  }

  function updateShrimps(dt) {
    for (const s of shrimps) {
      if (!s.g.visible) continue;
      const p = s.g.position;
      if (s.jump) {
        s.jump.age += dt;
        const t = Math.min(1, s.jump.age / 0.65);
        p.x = s.jump.x + s.jump.dx * t;
        p.z = s.jump.z + s.jump.dz * t;
        p.y = terrainHeight(p.x, p.z) + 0.012 + Math.sin(t * Math.PI) * 0.28;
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
      if (time > (s.scareUntil || 0) && scare.strength > 0.25 && (scare.global || Math.hypot(p.x - scare.p.x, p.z - scare.p.z) < 2.1)) {
        const dx = -Math.cos(s.heading) * 0.45;
        const dz = Math.sin(s.heading) * 0.45;
        let clear = true;
        for (let k = 1; k <= 12; k++) {
          if (
            shrimpBlocked(p.x + (dx * k) / 12, p.z + (dz * k) / 12, obstacles, terrainHeight) ||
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
      if (shrimpBlocked(p.x, p.z, obstacles, terrainHeight)) {
        const safe = safeShrimpPosition(
          p,
          obstacles,
          terrainHeight,
          shrimps.filter(o => o !== s && o.g.visible).map(o => o.g.position)
        );
        p.x = safe.x;
        p.z = safe.z;
        s.route = null;
      }
      let target = null;
      let best = 1.5;
      for (const food of foods) {
        if (!food.settled) continue;
        const d = p.distanceTo(food.m.position);
        if (d < best) {
          best = d;
          target = food;
        }
      }
      if (!s.route || (s.route.length === 0 && time > (s.routeAt || 0)) || (target !== s.routeFood && !s.escaping)) {
        const goal = target ? target.m.position : { x: rng(-4.3, 4.3), z: rng(-1.95, 2.05) };
        s.route = planShrimpRoute(p, goal, obstacles, terrainHeight);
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
          s.route = planShrimpRoute(p, { x: 0, z: 1.9 }, obstacles, terrainHeight);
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
        if (!shrimpBlocked(x, z, obstacles, terrainHeight)) {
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
        walking = move > 0 && !shrimpBlocked(x, z, obstacles, terrainHeight);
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
      p.y = terrainHeight(p.x, p.z) + 0.012;
      s.g.rotation.y = s.heading;
      const slope =
        (terrainHeight(p.x + 0.03 * Math.cos(s.heading), p.z - 0.03 * Math.sin(s.heading)) -
          terrainHeight(p.x - 0.03 * Math.cos(s.heading), p.z + 0.03 * Math.sin(s.heading))) /
        0.06;
      s.g.rotation.z = Math.atan(slope);
      s.phase += dt * (walking ? 10 : 3);
      s.legs.forEach((leg, i) => (leg.rotation.y = Math.sin(s.phase + i * 1.5) * (walking ? 0.28 : 0.1)));
      s.antennae.forEach((a, i) => (a.rotation.y = Math.sin(time * 1.4 + s.phase * 0.1 + i) * 0.08));
      if (target && best < 0.18) {
        root.remove(target.m);
        foods.splice(foods.indexOf(target), 1);
        s.eaten++;
        s.restUntil = time + 2;
        s.routeAt = 0;
      }
    }
  }

  // Tank Environment seam for standalone Resident modules (Ticket 03 consolidates inline food pipeline)
  const tankEnvironment = {
    getGroundY: (x, z) => terrainHeight(x, z),
    getObstacles: () => obstacles.slice(),
    getEdibleFoods: filter => {
      if (!filter) return foods.slice();
      return foods.filter(food => {
        if (filter.kind !== undefined && food.kind !== filter.kind) return false;
        if (filter.airborne !== undefined && food.airborne !== filter.airborne) return false;
        if (filter.settled !== undefined && food.settled !== filter.settled) return false;
        return true;
      });
    },
    isFoodActive: food => Boolean(food && foods.includes(food)),
    consumeFood: food => {
      const idx = foods.indexOf(food);
      if (idx === -1) return false;
      foods.splice(idx, 1);
      root.remove(food.m);
      if (food.kind === 'bloodworm' && food.m.geometry) food.m.geometry.dispose();
      return true;
    },
  };

  // Other resident species
  const glassCats = [];
  for (let index = 0; index < 2; index++) {
    glassCats.push(
      createGlassCatfish({
        root,
        tankEnvironment,
        index,
        peers: glassCats,
        random: rand,
        onEat: () => {
          eaten++;
          updateStatus('玻璃貓魚進食');
        },
      })
    );
  }
  const loaches = Array.from({ length: 3 }, (_, index) =>
    createLoach({
      root,
      tankEnvironment,
      index,
      random: rand,
      onEat: () => {
        eaten++;
        updateStatus('蛇魚覓食');
      },
    })
  );
  const cories = [];
  for (let i = 0; i < 2; i++) {
    cories.push(
      createCory({
        root,
        tankEnvironment,
        peers: cories,
        index: i,
        random: rand,
        onEat: () => {
          eaten++;
          updateStatus('鼠魚啄食');
        },
      })
    );
  }
  const puffers = [];
  for (const [index, size] of [0.72, 0.82, 0.92, 1].entries()) {
    puffers.push(
      createPuffer({
        root,
        tankEnvironment,
        random: rand,
        createCanvas: makeCanvas,
        index,
        size,
        peers: puffers,
        onEat: () => {
          eaten++;
          updateStatus('巧克力娃娃啄食赤蟲');
        },
      })
    );
  }

  // Bubbles
  const bubbles = new T.InstancedMesh(
    new T.SphereGeometry(0.018, 6, 5),
    new T.MeshPhongMaterial({ color: 0xc2f1e3, transparent: true, opacity: 0.35, shininess: 100 }),
    65
  );
  root.add(bubbles);
  const bubbleData = Array.from({ length: 65 }, () => ({
    x: rng(-4.7, -4.1),
    y: rng(0.4, waterY - 0.05),
    z: rng(-1.8, -1.1),
    speed: rng(0.13, 0.3),
    p: rand() * 7,
  }));
  function updateBubbles(dt) {
    bubbleData.forEach((b, i) => {
      b.y += b.speed * dt;
      if (b.y > waterY - 0.03) {
        b.y = 0.4;
        disturb(b.x, b.z, 0.018);
      }
      dummy.position.set(b.x + Math.sin(time + b.p) * 0.06 * flow, b.y, b.z + Math.cos(time * 0.7 + b.p) * 0.04);
      dummy.scale.setScalar(0.5 + b.speed * 2);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      bubbles.setMatrixAt(i, dummy.matrix);
    });
    bubbles.instanceMatrix.needsUpdate = true;
  }

  // Camera & picking
  let yaw = 0.025;
  let pitch = 0.13;
  let distance = 18.6;
  let targetYaw = yaw;
  let targetPitch = pitch;
  let targetDistance = distance;
  const look = V(0, 2.05, 0);

  function setViewport(width, height) {
    const safeWidth = Math.max(1, width);
    const safeHeight = Math.max(1, height);
    viewportHeight = safeHeight;
    camera.aspect = safeWidth / safeHeight;
    camera.updateProjectionMatrix();
  }

  function updateCameraView(dt) {
    if (autoOrbit && !paused) targetYaw += dt * 0.11;
    const blend = 1 - Math.exp(-dt * 9);
    yaw = T.MathUtils.lerp(yaw, targetYaw, blend);
    pitch = T.MathUtils.lerp(pitch, targetPitch, blend);
    distance = T.MathUtils.lerp(distance, targetDistance, blend);
    const fit = camera.aspect < 1.1 ? 1.35 : 1;
    camera.position.set(
      Math.sin(yaw) * Math.cos(pitch) * distance * fit,
      look.y + Math.sin(pitch) * distance * fit,
      Math.cos(yaw) * Math.cos(pitch) * distance * fit
    );
    camera.lookAt(look);
  }

  function adjustCamera({ yawDelta = 0, pitchDelta = 0, zoomFactor = 1, distanceDelta = 0, minPitch } = {}) {
    targetYaw += yawDelta;
    targetPitch = T.MathUtils.clamp(targetPitch + pitchDelta, -0.03, 1.2);
    if (minPitch !== undefined) {
      targetPitch = T.MathUtils.clamp(Math.max(targetPitch, minPitch), -0.03, 1.2);
    }
    targetDistance = T.MathUtils.clamp(targetDistance * zoomFactor + distanceDelta, 10, 30);
  }

  function resetCamera() {
    targetYaw = 0;
    targetPitch = 0.13;
    targetDistance = 18.6;
    autoOrbit = false;
  }

  const raycaster = new T.Raycaster();
  const pointer = new T.Vector2();
  const waterPlane = new T.Plane(V(0, 1, 0), -waterY);
  const frontPlane = new T.Plane(V(0, 0, 1), 0);

  function pickWaterPoint(ndcX, ndcY) {
    pointer.set(ndcX, ndcY);
    raycaster.setFromCamera(pointer, camera);
    const p = V();
    if (!raycaster.ray.intersectPlane(waterPlane, p) || Math.abs(p.x) > 4.9 || Math.abs(p.z) > 2.4) return null;
    return { x: p.x, y: p.y, z: p.z };
  }

  function pickFeedPoint(ndcX, ndcY) {
    const waterHit = pickWaterPoint(ndcX, ndcY);
    if (waterHit) return waterHit;
    const hit = V();
    raycaster.ray.intersectPlane(frontPlane, hit);
    return { x: clamp(hit.x, -4.4, 4.4), y: waterY, z: clamp(hit.z, -2, 2) };
  }

  // Physics stepping
  function physics(dt) {
    time += dt;
    uniforms.time.value = time;
    uniforms.flow.value = flow;
    waterStep(dt);
    const stepContext = { time, scare };
    if (reefMode) reef.step(dt, stepContext);
    updateShrimps(dt);
    for (const c of cories) if (c.g.visible) c.step(dt, stepContext);
    for (const l of loaches) if (l.g.visible) l.step(dt, stepContext);
    for (const c of glassCats) if (c.g.visible) c.step(dt, stepContext);
    for (const p of puffers) if (p.g.visible) p.step(dt, stepContext);
    scare.strength *= Math.exp(-dt * 1.4);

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
          disturb(food.m.position.x, food.m.position.z, 0.025);
        }
        continue;
      }
      food.age += dt;
      const terminal = food.age < food.floatTime ? 0 : -food.sinkSpeed;
      food.vy += (terminal - food.vy) * (1 - Math.exp(-dt * 6));
      food.m.position.y += food.vy * dt;
      const surface = food.age < food.floatTime;
      if (surface) {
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
    }

    for (const f of fishes.filter(fish => fish.g.visible)) {
      f.cooldown = Math.max(0, f.cooldown - dt);
      f.hunger = clamp(f.hunger + dt * 0.00045, 0, 1);
      f.stress = Math.max(0, f.stress - dt * 0.05);
      if (scare.strength > 0.15 && f.p.distanceTo(scare.p) < 2) {
        f.stress = Math.max(f.stress, 0.65 * (1 - f.boldness));
      }
      if (f.target && !foods.includes(f.target)) f.target = null;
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
          root.remove(f.target.m);
          foods.splice(foods.indexOf(f.target), 1);
          f.target = null;
          f.eaten++;
          eaten++;
          f.hunger = Math.max(0, f.hunger - rng(0.13, 0.24));
          f.cooldown = rng(2, 6);
          f.state = 'glide';
          f.restUntil = time + rng(0.5, 1.4);
          updateStatus('輕啄一口');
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
      for (const ob of obstacles) {
        delta.copy(f.p).sub(ob.p);
        const d = delta.length();
        if (d < ob.r + 0.25 && d > 0.001) force.addScaledVector(delta, ((ob.r + 0.25 - d) * 4) / d);
      }
      if (scare.strength > 0.02) {
        delta.copy(f.p).sub(scare.p);
        const d = delta.length();
        if (d < 2.4 && d > 0.01) force.addScaledVector(delta, scare.strength / (d + 0.2));
      }

      force.addScaledVector(f.v, -0.22 * f.v.length());
      force.x += slosh.vx * 0.035;
      force.z += slosh.vz * 0.035;
      force.clampLength(0, 1.6);
      f.v.addScaledVector(force, dt);
      f.v.clampLength(0.025, f.target ? 0.82 : 0.58);
      f.p.addScaledVector(f.v, dt);

      for (const ob of obstacles) {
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

    for (const food of foods) {
      const floor = terrainHeight(food.m.position.x, food.m.position.z) + 0.025;
      if (!food.airborne && food.m.position.y < floor) {
        food.m.position.y = floor;
        food.settled = true;
        food.vy = 0;
      }
    }
    for (let i = foods.length - 1; i >= 0; i--) {
      if (foods[i].age > 180) {
        root.remove(foods[i].m);
        if (foods[i].kind === 'bloodworm') foods[i].m.geometry.dispose();
        foods.splice(i, 1);
      }
    }
  }

  function updateVisuals(dt = 0) {
    updateWaterMesh(time);
    for (const f of fishes) bendFish(f, 0);
    updateBubbles(dt);
    themes.update(time);
    if (foods.length && time - lastStatus > 2) {
      updateStatus();
      lastStatus = time;
    }
  }

  // Themes & Reef
  const themes = createThemes({
    root,
    classicDecor,
    obstacles,
    terrainHeight,
    ambient,
    sun,
    rim,
    aquaFill,
    violetFill,
    waterMaterial: wm,
    night: () => night,
  });
  const reef = createReef({
    root,
    tankEnvironment,
    onEat: () => {
      eaten++;
      updateStatus('小丑魚進食');
    },
  });

  // Tank Configuration & Resident Selection
  const communitySpecies = ['blue', 'redtail', 'cardinal', 'gold', 'blueShrimp', 'crystal', 'glassCat'];
  const allCommunitySpecies = [...communitySpecies, 'cory', 'loach'];
  const residentGroups = {
    'blue,redtail,cardinal': ['blue', 'redtail', 'cardinal'],
    'gold,blueShrimp,crystal': ['gold', 'blueShrimp', 'crystal'],
  };
  let selectedSpecies = new Set(allCommunitySpecies);
  let savedCommunity = new Set(allCommunitySpecies);
  let allowedFoodTypes = new Set(['pellet', 'sinking']);
  const fishSpecies = f => (f.blue ? 'blue' : f.redtail ? 'redtail' : 'cardinal');

  function applySpecies() {
    for (const food of foods) {
      root.remove(food.m);
      if (food.kind === 'bloodworm') food.m.geometry.dispose();
    }
    foods.length = 0;
    for (const f of fishes) {
      f.g.visible = selectedSpecies.has(fishSpecies(f));
      f.target = null;
    }
    for (const s of shrimps) {
      s.g.visible = selectedSpecies.has(['gold', 'blueShrimp', 'crystal'][s.kind]);
    }
    for (const c of glassCats) c.g.visible = selectedSpecies.has('glassCat');
    for (const c of cories) c.g.visible = selectedSpecies.has('cory');
    for (const l of loaches) l.g.visible = selectedSpecies.has('loach');
    for (const p of puffers) {
      p.g.visible = selectedSpecies.has('puffer');
      p.target = null;
    }
    const allowed = new Set();
    if (selectedSpecies.has('reef')) allowed.add('pellet');
    if ([...selectedSpecies].some(k => communitySpecies.includes(k))) allowed.add('pellet');
    if (selectedSpecies.has('cory') || selectedSpecies.has('loach')) allowed.add('sinking');
    if (selectedSpecies.has('puffer')) allowed.add('bloodworm');
    allowedFoodTypes = allowed;
    if (!allowed.has(feedKind)) feedKind = [...allowed][0] || 'pellet';
    residents = selectedSpecies.size === 1 && selectedSpecies.has('puffer') ? 'puffer' : 'community';
    emitStatus(selectedSpecies.size ? '居民已更新' : '勾選居民，開始佈置');
  }

  function setTankConfiguration(config) {
    if (!selectedSpecies.has('puffer') && !reefMode) savedCommunity = new Set(selectedSpecies);
    const wasReef = reefMode;
    reefMode = config === 'reef';
    if (reefMode && !wasReef) {
      savedFreshTheme = themes.current;
      themes.apply('classic');
    }
    if (!reefMode && wasReef) {
      themes.apply(savedFreshTheme);
    }
    reef.group.visible = reefMode;
    terrainMesh.visible = !reefMode;
    pebble.visible = !reefMode;
    soilWall.visible = !reefMode;
    if (reefMode) {
      for (const o of classicDecor) o.visible = false;
      for (const r of landscapeRocks) r.visible = false;
    }
    selectedSpecies =
      config === 'reef'
        ? new Set(['reef'])
        : config === 'puffer'
        ? new Set(['puffer'])
        : config === 'cory'
        ? new Set(allCommunitySpecies)
        : new Set(savedCommunity);
    feedKind = config === 'puffer' ? 'bloodworm' : config === 'cory' ? 'sinking' : 'pellet';
    applySpecies();
    return getSnapshot();
  }

  function toggleSpecies(key, checked) {
    if (key === 'puffer') {
      return setTankConfiguration(checked ? 'puffer' : 'community');
    }
    if (selectedSpecies.has('puffer') || reefMode) return getSnapshot();
    if (checked) selectedSpecies.add(key);
    else selectedSpecies.delete(key);
    savedCommunity = new Set(selectedSpecies);
    applySpecies();
    return getSnapshot();
  }

  function selectResidentGroup(keys, checked) {
    if (selectedSpecies.has('puffer') || reefMode) return getSnapshot();
    for (const key of keys) {
      if (checked) selectedSpecies.add(key);
      else selectedSpecies.delete(key);
    }
    savedCommunity = new Set(selectedSpecies);
    applySpecies();
    return getSnapshot();
  }

  function selectAllResidents(checked) {
    return selectResidentGroup(allCommunitySpecies, checked);
  }

  function setTheme(name) {
    if (reefMode) return themes.current;
    return themes.apply(name);
  }

  function setFoodType(kind) {
    feedKind = ['bloodworm', 'sinking'].includes(kind) ? kind : 'pellet';
    return feedKind;
  }

  function setPaused(nextPaused) {
    paused = Boolean(nextPaused);
    return paused;
  }

  function setFlow(flow01) {
    flow = clamp(Number(flow01), 0, 1);
    return flow;
  }

  function setAutoOrbit(enabled) {
    autoOrbit = Boolean(enabled);
    return autoOrbit;
  }

  function setNightMode(nextNight) {
    night = Boolean(nextNight);
    ambient.intensity = night ? 0.8 : 1.75;
    sun.intensity = night ? 0.75 : 3.6;
    rim.intensity = night ? 1.1 : 1.7;
    aquaFill.intensity = night ? 0.3 : 0.85;
    violetFill.intensity = night ? 0.3 : 0.65;
    sun.color.set(night ? 0x8aabff : 0xe7f3ff);
    exposure = night ? 1 : 1.35;
    onExposureChange(exposure);
    themes.lighting();
    return night;
  }

  function setLightColor(color) {
    lightColor = color === 'blue' ? 'blue' : 'white';
    themes.setLight(lightColor, brightness);
    return lightColor;
  }

  function setBrightness(brightness01) {
    brightness = clamp(Number(brightness01) || 0, 0, 2);
    themes.setLight(lightColor, brightness);
    return brightness;
  }

  // Focused explicit regression-setup helpers
  function placeShrimpForTest(index, config = {}) {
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

  function triggerStartle({ x = 0, y = 2, z = 0, strength = 1, global = true } = {}) {
    scare.p.set(x, y, z);
    scare.strength = strength;
    scare.global = Boolean(global);
  }

  function preparePufferFeedingTest({ pufferIndex = 0, hunger = 0.9, acclimation = 0, offset = { x: 0.28, y: 0, z: 0 } } = {}) {
    const p = puffers[pufferIndex];
    if (!p) throw new RangeError(`Invalid puffer index: ${pufferIndex}`);
    p.acclimation = acclimation;
    p.hunger = hunger;
    const target = foods[0];
    if (target) {
      target.airborne = false;
      target.floatTime = 100;
      target.age = 0;
      target.vy = 0;
      target.sinkSpeed = 0;
      target.m.position.set(p.p.x + offset.x, p.p.y + offset.y, p.p.z + offset.z);
    }
  }

  function prepareCoryFeedingTest({ coryIndex = 0 } = {}) {
    const c = cories[coryIndex];
    if (!c) throw new RangeError(`Invalid cory index: ${coryIndex}`);
    for (const food of foods) {
      food.airborne = false;
      food.settled = true;
      food.m.position.copy(c.g.position);
    }
  }

  function setFishForTest(index, { hunger, cooldown, mealInterest, recheckFood = true } = {}) {
    const f = fishes[index];
    if (!f) throw new RangeError(`Invalid fish index: ${index}`);
    if (hunger !== undefined) f.hunger = hunger;
    if (cooldown !== undefined) f.cooldown = cooldown;
    if (mealInterest !== undefined) f.mealInterest = mealInterest;
    if (recheckFood) chooseFood(f);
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

  function computeSelectState(keys) {
    const n = keys.filter(k => selectedSpecies.has(k)).length;
    return {
      checked: n === keys.length,
      indeterminate: n > 0 && n < keys.length,
    };
  }

  function getSnapshot({ includeGeometryChecks = false } = {}) {
    const fishCount =
      (reefMode ? 2 : 0) +
      glassCats.filter(c => c.g.visible).length +
      loaches.filter(l => l.g.visible).length +
      fishes.filter(f => f.g.visible).length +
      cories.filter(c => c.g.visible).length +
      puffers.filter(p => p.g.visible).length;
    const shrimpCount = shrimps.filter(s => s.g.visible).length;
    const fixedResidents = selectedSpecies.has('puffer') || reefMode;
    const tankConfiguration = reefMode ? 'reef' : selectedSpecies.has('puffer') ? 'puffer' : 'community';
    const feedingCount =
      fishes.filter(f => f.g.visible && f.target).length +
      puffers.filter(p => p.g.visible && p.target).length;

    let waveEnergy = 0;
    for (let i = 0; i < heights.length; i++) {
      waveEnergy += heights[i] * heights[i] + velocity[i] * velocity[i];
    }

    const prideFlags = themes.pride.children.filter(o => o.name === 'pride-flag');
    let prideGeometryFinite = null;
    if (includeGeometryChecks) {
      prideGeometryFinite = true;
      themes.pride.traverse(o => {
        const p = o.geometry?.attributes?.position;
        if (p && !p.array.every(Number.isFinite)) prideGeometryFinite = false;
      });
    }

    const groupSelectStates = {};
    for (const [groupKey, keys] of Object.entries(residentGroups)) {
      groupSelectStates[groupKey] = computeSelectState(keys);
    }

    return {
      time,
      paused,
      autoOrbit,
      flow,
      theme: themes.current,
      tankConfiguration,
      residents: reefMode ? 'reef' : residents,
      reefMode,
      selectedSpecies: [...selectedSpecies],
      allowedFoodTypes: [...allowedFoodTypes],
      foodType: feedKind,
      fishCount,
      shrimpCount,
      eaten,
      feedingCount,
      fixedResidents,
      fixedResidentsLabel: reefMode ? '居民 · 小丑魚 2 尾 · 珊瑚' : '居民 · 巧克力娃娃 4 尾',
      residentSummary: selectedSpecies.has('puffer') ? '居民 · 巧克力娃娃 4 尾' : `居民 · 已選 ${selectedSpecies.size} 種`,
      selectAllState: computeSelectState(allCommunitySpecies),
      groupSelectStates,
      lighting: {
        night,
        color: lightColor,
        brightness,
        exposure,
        ambientIntensity: ambient.intensity,
        sunIntensity: sun.intensity,
        rimIntensity: rim.intensity,
        aquaFillIntensity: aquaFill.intensity,
        violetFillIntensity: violetFill.intensity,
        sunColor: sun.color.getHex(),
      },
      water: {
        y: waterY,
        slosh: { x: slosh.x, z: slosh.z, vx: slosh.vx, vz: slosh.vz },
        waveEnergy,
        geometryVersion: wg.attributes.position.version,
        heightsLength: heights.length,
        heights: Array.from(heights),
      },
      camera: {
        yaw,
        pitch,
        distance,
        targetYaw,
        targetPitch,
        targetDistance,
        aspect: camera.aspect,
        fov: camera.fov,
        position: { x: camera.position.x, y: camera.position.y, z: camera.position.z },
      },
      foods: foods.map(food => ({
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
      })),
      fishes: fishes.map(f => {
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
      }),
      shrimps: shrimps.map((s, index) => ({
        index,
        kind: s.kind,
        visible: s.g.visible,
        position: { x: s.g.position.x, y: s.g.position.y, z: s.g.position.z },
        heading: s.heading,
        eaten: s.eaten,
        jumping: Boolean(s.jump),
        escaping: Boolean(s.escaping),
        routeLength: s.route ? s.route.length : 0,
      })),
      puffers: puffers.map((p, index) => ({
        index,
        scale: p.g.scale.x,
        visible: p.g.visible,
        position: { x: p.p.x, y: p.p.y, z: p.p.z },
        state: p.state,
        hunger: p.hunger,
        eaten: p.eaten,
        acclimation: p.acclimation,
        hasTarget: Boolean(p.target),
      })),
      cories: cories.map((c, index) => ({
        index,
        visible: c.g.visible,
        position: { x: c.g.position.x, y: c.g.position.y, z: c.g.position.z },
        rotation: { x: c.g.rotation.x, y: c.g.rotation.y, z: c.g.rotation.z },
        eaten: c.eaten,
      })),
      loaches: loaches.map((l, index) => {
        const body = l.g.children.find(m => m.geometry?.attributes?.color);
        return {
          index,
          visible: l.g.visible,
          bodyLength: l.g.userData.bodyLength,
          position: { x: l.head.x, y: terrainHeight(l.head.x, l.head.z) + 0.065, z: l.head.z },
          childPositionsFinite: l.g.children.every(m => m.position.toArray().every(Number.isFinite)),
          hasColorAttribute: Boolean(body),
          bodyVerticesFinite: includeGeometryChecks
            ? Boolean(body && body.geometry.attributes.position.array.every(Number.isFinite))
            : null,
        };
      }),
      glassCats: glassCats.map((c, index) => ({
        index,
        visible: c.g.visible,
        position: { x: c.g.position.x, y: c.g.position.y, z: c.g.position.z },
      })),
      reef: {
        visible: reef.group.visible,
        fishCount: reef.fish.length,
        fishes: reef.fish.map(f => ({
          position: { x: f.g.position.x, y: f.g.position.y, z: f.g.position.z },
        })),
      },
      obstacles: {
        count: obstacles.length,
        items: obstacles.map(o => ({
          p: { x: o.p.x, y: o.p.y, z: o.p.z },
          r: o.r,
          ...(o.shrimpRadius !== undefined ? { shrimpRadius: o.shrimpRadius } : {}),
          ...(o.shrimpShape ? { shrimpShape: { ...o.shrimpShape } } : {}),
        })),
      },
      scenery: {
        halloweenVisible: themes.group.visible,
        prideVisible: themes.pride.visible,
        prideFlagCount: prideFlags.length,
        prideFlagAngles: prideFlags.map(f => f.rotation.x),
        prideGeometryFinite,
        landscapeRockCount: landscapeRocks.length,
        landscapeRocksVisible: landscapeRocks.every(o => o.visible),
        landscapeRocksAttached: landscapeRocks.every(o => o.parent === root),
        landscapeRocksDetached: landscapeRocks.every(o => !o.visible && o.parent === null),
      },
      statusMessage,
    };
  }

  // Initial visual and configuration sync
  updateWaterMesh(0);
  updateCameraView(1);
  setTankConfiguration('community');

  return {
    scene,
    camera,
    step: physics,
    updateVisuals,
    updateFoodVisibility,
    updateCameraView,
    feedAt,
    disturb,
    rockTank,
    pickWaterPoint,
    pickFeedPoint,
    setViewport,
    adjustCamera,
    resetCamera,
    setAutoOrbit,
    setPaused,
    setFlow,
    setTheme,
    setTankConfiguration,
    toggleSpecies,
    selectResidentGroup,
    selectAllResidents,
    setFoodType,
    setNightMode,
    setLightColor,
    setBrightness,
    getSnapshot,
    placeShrimpForTest,
    triggerStartle,
    preparePufferFeedingTest,
    prepareCoryFeedingTest,
    setFishForTest,
    createBloodwormSample,
  };
}
