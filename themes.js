import * as T from './three.module.js';
import { buildHalloweenScenery } from './theme-halloween.js';
import { buildPrideScenery } from './theme-pride.js';
import { buildChristmasScenery } from './theme-christmas.js';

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

function collectPlantClearings(classicPlants, predicates) {
  const clearings = Object.fromEntries(Object.keys(predicates).map(key => [key, []]));
  const tmp = new T.Matrix4();
  const pos = new T.Vector3();

  for (const plant of classicPlants) {
    if (!plant?.isInstancedMesh) continue;
    for (let i = 0; i < plant.count; i++) {
      plant.getMatrixAt(i, tmp);
      pos.setFromMatrixPosition(tmp);
      for (const [key, shouldClear] of Object.entries(predicates)) {
        if (shouldClear(pos.x, pos.z)) {
          clearings[key].push({ plant, i, matrix: tmp.clone() });
        }
      }
    }
  }

  return clearings;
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

  const halloween = buildHalloweenScenery(root, groundY);
  const pride = buildPrideScenery(root, groundY);
  const christmas = buildChristmasScenery(root, groundY);
  const sceneryGroups = [halloween.group, pride.group, christmas.group];

  const classicObstacles = tankEnvironment.getObstacles();
  const decorVisibility = classicDecor.map(o => o.visible);
  const plantVisibility = classicPlants.map(p => p.visible);
  const classicPlantSet = new Set(classicPlants);

  const savedColors = [];
  root.traverse(o => {
    if (
      o.isMesh &&
      sceneryGroups.every(g => !g.getObjectById(o.id)) &&
      o.material?.color
    ) {
      savedColors.push([o.material, o.material.color.clone()]);
    }
  });
  const waterBaseColor = waterMaterial?.color ? waterMaterial.color.clone() : null;

  const clearings = collectPlantClearings(classicPlants, {
    halloween: halloween.shouldClearPlant,
    pride: pride.shouldClearPlant,
    christmas: christmas.shouldClearPlant,
  });
  const allClearings = Object.values(clearings).flat();
  const zeroMatrix = new T.Matrix4().makeScale(0, 0, 0);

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
      group: halloween.group,
      clearings: clearings.halloween,
      obstacles: halloween.obstacles,
      waterTint: 0x8871bb,
      rimColor: 0xc8b4ff,
      violetFillColor: 0xffe0bf,
      update: halloween.update,
    },
    pride: {
      group: pride.group,
      clearings: clearings.pride,
      obstacles: pride.obstacles,
      waterTint: 0xb4ddeb,
      rimColor: 0xd8b8ff,
      violetFillColor: 0xe3edff,
      update: pride.update,
    },
    christmas: {
      group: christmas.group,
      clearings: clearings.christmas,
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
    return {
      ...halloween.getSnapshot(),
      ...pride.getSnapshot({ includeGeometryChecks }),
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

    for (const entry of allClearings) {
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
