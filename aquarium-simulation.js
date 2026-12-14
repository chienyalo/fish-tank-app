import { createReef } from './reef.js';
import { createGlassCatfish } from './glass-catfish.js';
import { createLoach } from './loach.js';
import { createCory } from './cory.js';
import { createPuffer } from './puffer.js';
import { createTetras } from './tetras.js';
import { createShrimps } from './shrimp.js';
import { createTankEnvironment } from './tank-environment.js';
import { createTankConfiguration } from './tank-configuration.js';
import { createThemes } from './themes.js';
import * as T from './three.module.js';
import { clamp } from './biology.js';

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
  const initialObstacles = [];
  const classicDecor = [];
  const classicPlants = [];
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
    classicDecor.push(mesh);
    for (let i = 0; i <= 16; i++) {
      initialObstacles.push({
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
    classicDecor.push(m);
    initialObstacles.push({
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
  classicDecor.push(moss);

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
    classicPlants.push(mesh);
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
  classicPlants.push(grass);

  const tallgrass = new T.InstancedMesh(grassGeo, plantMat(0x568b36), 120);
  for (let i = 0; i < 120; i++) {
    dummy.position.set(rng(-4.5, 2), 0.23, rng(-2.25, -1.1));
    dummy.scale.set(rng(1, 2), rng(2, 5), 1);
    dummy.rotation.set(rng(-0.15, 0.15), rand() * 6.28, rng(-0.3, 0.3));
    dummy.updateMatrix();
    tallgrass.setMatrixAt(i, dummy.matrix);
  }
  root.add(tallgrass);
  classicPlants.push(tallgrass);

  const roots = new T.InstancedMesh(new T.CylinderGeometry(0.008, 0.003, 1, 3), plantMat(0x73934d), 35);
  for (let i = 0; i < 35; i++) {
    dummy.position.set(rng(-4.6, 4.6), 4.77 - rng(0.05, 0.3), rng(-2.3, -1.5));
    dummy.rotation.set(rng(-0.12, 0.12), 0, rng(-0.12, 0.12));
    dummy.scale.set(1, rng(0.2, 0.65), 1);
    dummy.updateMatrix();
    roots.setMatrixAt(i, dummy.matrix);
  }
  root.add(roots);
  classicPlants.push(roots);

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
  let autoOrbit = false;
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

  // Tank environment, schooling tetras, and ornamental shrimp
  let eaten = 0;
  let mealId = 0;
  let lastStatus = 0;
  let tetras = null;
  let shrimps = null;

  const tankEnvironment = createTankEnvironment({
    root,
    terrainHeight,
    obstacles: initialObstacles,
    waterY,
    random: rand,
    onWaterEntry: (x, z, strength) => disturb(x, z, strength),
    onFeedRemoved: feed => {
      tetras?.clearTargetForFeed(feed);
      shrimps?.clearRouteForFeed(feed);
    },
  });

  tetras = createTetras({
    root,
    tankEnvironment,
    random: rand,
    createCanvas: makeCanvas,
    waterY,
    onEat: () => {
      eaten++;
      updateStatus('輕啄一口');
    },
  });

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

  function updateStatus(prefix = '') {
    const feeding =
      tetras.getFeedingCount() +
      puffers.filter(p => p.g.visible && p.target).length;
    emitStatus(`${prefix ? prefix + ' · ' : ''}${feeding} 尾覓食 · ${tankEnvironment.getFeedCount()} 顆剩餘 · 已吃 ${eaten} 顆`);
  }

  function feedAt(x, z) {
    if (paused) {
      emitStatus('先繼續播放，再來餵魚。');
      return false;
    }
    mealId++;
    tankEnvironment.spawnFeed(x, z, tankConfig.getState().feedKind);
    tetras.notifyMeal(mealId, time);
    updateStatus('已投食，可繼續點擊餵食');
    return true;
  }

  function updateFoodVisibility(heightOverride) {
    tankEnvironment.updateFeedVisibility(camera, heightOverride ?? viewportHeight);
  }

  shrimps = createShrimps({
    root,
    tankEnvironment,
    random: rand,
  });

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
    if (tankConfig.isReefMode()) reef.step(dt, stepContext);
    shrimps.step(dt, stepContext);
    for (const c of cories) if (c.g.visible) c.step(dt, stepContext);
    for (const l of loaches) if (l.g.visible) l.step(dt, stepContext);
    for (const c of glassCats) if (c.g.visible) c.step(dt, stepContext);
    for (const p of puffers) if (p.g.visible) p.step(dt, stepContext);
    scare.strength *= Math.exp(-dt * 1.4);

    tankEnvironment.stepFeed(dt, { time, flow, slosh });
    tetras.step(dt, { time, scare, slosh, flow, waterY });
  }

  function updateVisuals(dt = 0) {
    updateWaterMesh(time);
    tetras.updateVisuals(time);
    updateBubbles(dt);
    themes.update(time);
    if (tankEnvironment.getFeedCount() && time - lastStatus > 2) {
      updateStatus();
      lastStatus = time;
    }
  }

  // Themes & Reef
  const themes = createThemes({
    scene,
    root,
    tankEnvironment,
    waterMaterial: wm,
    classicDecor,
    classicPlants,
    landscapeRocks,
    onExposureChange,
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
  const tankConfig = createTankConfiguration({ initialTheme: themes.current });

  function applyConfigurationState(state) {
    if (state.themeToApply) {
      themes.apply(state.themeToApply);
    }
    reef.group.visible = state.reefMode;
    terrainMesh.visible = !state.reefMode;
    pebble.visible = !state.reefMode;
    soilWall.visible = !state.reefMode;
    if (state.reefMode) {
      for (const o of classicDecor) o.visible = false;
      for (const p of classicPlants) p.visible = false;
      for (const r of landscapeRocks) r.visible = false;
    }
    tankEnvironment.clearFeed();
    const isSpeciesSelected = key => tankConfig.isSpeciesSelected(key);
    tetras.setSpeciesVisibility(isSpeciesSelected);
    shrimps.setSpeciesVisibility(isSpeciesSelected);
    for (const c of glassCats) c.g.visible = tankConfig.isSpeciesSelected('glassCat');
    for (const c of cories) c.g.visible = tankConfig.isSpeciesSelected('cory');
    for (const l of loaches) l.g.visible = tankConfig.isSpeciesSelected('loach');
    for (const p of puffers) {
      p.g.visible = tankConfig.isSpeciesSelected('puffer');
      p.target = null;
    }
    emitStatus(state.statusMessage);
  }

  function setTankConfiguration(config) {
    const state = tankConfig.setConfiguration(config, { currentTheme: themes.current });
    applyConfigurationState(state);
    return getSnapshot();
  }

  function toggleSpecies(key, checked) {
    const state = tankConfig.toggleSpecies(key, checked, { currentTheme: themes.current });
    if (state.changed) applyConfigurationState(state);
    return getSnapshot();
  }

  function selectResidentGroup(keys, checked) {
    const state = tankConfig.selectGroup(keys, checked);
    if (state.changed) applyConfigurationState(state);
    return getSnapshot();
  }

  function selectAllResidents(checked) {
    const state = tankConfig.selectAll(checked);
    if (state.changed) applyConfigurationState(state);
    return getSnapshot();
  }

  function setTheme(name) {
    if (tankConfig.isReefMode()) return themes.current;
    return themes.apply(name);
  }

  function setFoodType(kind) {
    return tankConfig.setFeedKind(kind);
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
    return themes.setLighting({ night: nextNight }).night;
  }

  function setLightColor(color) {
    return themes.setLighting({ color }).color;
  }

  function setBrightness(brightness01) {
    return themes.setLighting({ brightness: brightness01 }).brightness;
  }

  // Focused explicit regression-setup helpers
  function placeShrimpForTest(index, config = {}) {
    shrimps.placeForTest(index, config);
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
    tankEnvironment.clearFeed();
    tankEnvironment.spawnFeed(p.p.x + offset.x, p.p.z + offset.z, 'bloodworm', {
      count: 1,
      spread: 0,
      y: p.p.y + offset.y,
      airborne: false,
      floatTime: 100,
    });
  }

  function prepareCoryFeedingTest({ coryIndex = 0 } = {}) {
    const c = cories[coryIndex];
    if (!c) throw new RangeError(`Invalid cory index: ${coryIndex}`);
    const count = Math.max(1, tankEnvironment.getFeedCount());
    tankEnvironment.clearFeed();
    tankEnvironment.spawnFeed(c.g.position.x, c.g.position.z, 'sinking', {
      count,
      spread: 0,
      y: c.g.position.y,
      airborne: false,
      settled: true,
    });
  }

  function setFishForTest(index, testConfig = {}) {
    tetras.setForTest(index, testConfig);
  }

  function createBloodwormSample() {
    return tankEnvironment.createBloodwormSample();
  }

  function getSnapshot({ includeGeometryChecks = false } = {}) {
    const configState = tankConfig.getState();
    const fishCount =
      (configState.reefMode ? 2 : 0) +
      glassCats.filter(c => c.g.visible).length +
      loaches.filter(l => l.g.visible).length +
      tetras.getVisibleCount() +
      cories.filter(c => c.g.visible).length +
      puffers.filter(p => p.g.visible).length;
    const shrimpCount = shrimps.getVisibleCount();
    const feedingCount =
      tetras.getFeedingCount() +
      puffers.filter(p => p.g.visible && p.target).length;

    let waveEnergy = 0;
    for (let i = 0; i < heights.length; i++) {
      waveEnergy += heights[i] * heights[i] + velocity[i] * velocity[i];
    }

    const lightingState = themes.getLightingState();
    const sceneryState = themes.getScenerySnapshot({ includeGeometryChecks });
    const activeObstacles = tankEnvironment.getObstacles();

    return {
      time,
      paused,
      autoOrbit,
      flow,
      theme: themes.current,
      tankConfiguration: configState.tankConfiguration,
      residents: configState.residents,
      reefMode: configState.reefMode,
      selectedSpecies: configState.selectedSpecies,
      allowedFoodTypes: configState.allowedFeedKinds,
      foodType: configState.feedKind,
      fishCount,
      shrimpCount,
      eaten,
      feedingCount,
      fixedResidents: configState.fixedResidents,
      fixedResidentsLabel: configState.fixedResidentsLabel,
      residentSummary: configState.residentSummary,
      selectAllState: configState.selectAllState,
      groupSelectStates: configState.groupSelectStates,
      lighting: {
        night: lightingState.night,
        color: lightingState.color,
        brightness: lightingState.brightness,
        exposure: lightingState.exposure,
        ambientIntensity: lightingState.intensities.ambient,
        sunIntensity: lightingState.intensities.sun,
        rimIntensity: lightingState.intensities.rim,
        aquaFillIntensity: lightingState.intensities.aquaFill,
        violetFillIntensity: lightingState.intensities.violetFill,
        sunColor: lightingState.colors.sun,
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
      foods: tankEnvironment.getFeedSnapshot(),
      fishes: tetras.getSnapshot({ includeGeometryChecks }),
      shrimps: shrimps.getSnapshot(),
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
        count: activeObstacles.length,
        items: activeObstacles.map(o => ({
          p: { x: o.p.x, y: o.p.y, z: o.p.z },
          r: o.r,
          ...(o.shrimpRadius !== undefined ? { shrimpRadius: o.shrimpRadius } : {}),
          ...(o.shrimpShape ? { shrimpShape: { ...o.shrimpShape } } : {}),
        })),
      },
      scenery: {
        halloweenVisible: sceneryState.halloweenVisible,
        prideVisible: sceneryState.prideVisible,
        prideFlagCount: sceneryState.prideFlagCount,
        prideFlagAngles: sceneryState.prideFlagAngles,
        prideGeometryFinite: sceneryState.prideGeometryFinite,
        christmasVisible: sceneryState.christmasVisible,
        christmasLightCount: sceneryState.christmasLightCount,
        christmasStarGlow: sceneryState.christmasStarGlow,
        christmasGeometryFinite: sceneryState.christmasGeometryFinite,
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
