import * as T from './three.module.js';
import { createTankSimulation } from './aquarium-simulation.js';
import { setupFullscreen } from './fullscreen.js';
import { createAquariumSound } from './aquarium-audio.js';

export function mountAquariumHost(options = {}) {
  const {
    doc = typeof document !== 'undefined' ? document : null,
    win = typeof window !== 'undefined' ? window : null,
    storage = typeof localStorage !== 'undefined' ? localStorage : null,
    createRenderer,
    createAudio,
    setupFullscreenFn = setupFullscreen,
    ResizeObserverCtor = typeof ResizeObserver !== 'undefined' ? ResizeObserver : null,
    simulationOptions = {},
  } = options;

  if (!doc) throw new Error('mountAquariumHost requires a document instance');

  const $ = s => doc.querySelector(s);
  const canvas = $('#c');
  const host = $('#scene');
  const raf = win?.requestAnimationFrame?.bind(win) ?? globalThis.requestAnimationFrame;
  const caf = win?.cancelAnimationFrame?.bind(win) ?? globalThis.cancelAnimationFrame;
  const dpr = win?.devicePixelRatio ?? globalThis.devicePixelRatio ?? 1;

  let renderer;
  try {
    renderer = createRenderer
      ? createRenderer({ canvas, T })
      : new T.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  } catch (e) {
    const errEl = $('#error');
    if (errEl) errEl.style.display = 'grid';
    doc.querySelectorAll('.instrument-bar button,.instrument-bar input,#flow,#full').forEach(el => {
      el.disabled = true;
    });
    throw e;
  }

  renderer.setPixelRatio(Math.min(dpr, 1.7));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.35;

  const setHint = text => {
    const el = $('#hint');
    if (el) el.textContent = text;
  };

  const simulation = createTankSimulation({
    ...simulationOptions,
    createCanvas:
      simulationOptions.createCanvas ??
      ((width, height) => {
        const el = doc.createElement('canvas');
        el.width = width;
        el.height = height;
        return el;
      }),
    onStatus: message => {
      setHint(message);
      simulationOptions.onStatus?.(message);
    },
    onExposureChange: exp => {
      renderer.toneMappingExposure = exp;
      simulationOptions.onExposureChange?.(exp);
    },
  });

  let paused = false;
  let night = false;
  let autoOrbit = false;
  let reefMode = false;
  const modes = { orbit: true, ripple: false, feed: false };

  function resize() {
    const r = host.getBoundingClientRect();
    const width = Math.max(1, r.width);
    const height = Math.max(1, r.height);
    renderer.setSize(width, height, false);
    simulation.setViewport(width, height);
  }

  let resizeObserver = null;
  if (ResizeObserverCtor) {
    resizeObserver = new ResizeObserverCtor(resize);
    resizeObserver.observe(host);
  }
  resize();

  function pickNdc(e) {
    const r = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - r.left) / Math.max(1, r.width)) * 2 - 1,
      y: -((e.clientY - r.top) / Math.max(1, r.height)) * 2 + 1,
    };
  }

  const cleanups = [];
  function on(target, type, handler, opts) {
    target.addEventListener(type, handler, opts);
    cleanups.push(() => target.removeEventListener(type, handler, opts));
  }
  function bindProp(target, prop, handler) {
    target[prop] = handler;
    cleanups.push(() => {
      if (target[prop] === handler) target[prop] = null;
    });
  }

  let drag = null;
  const pointers = new Map();
  let pinchDist = 0;

  function resetGestures() {
    drag = null;
    pointers.clear();
    pinchDist = 0;
  }

  on(canvas, 'lostpointercapture', resetGestures);

  on(canvas, 'pointerdown', e => {
    canvas.focus?.();
    canvas.setPointerCapture?.(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    drag = { x: e.clientX, y: e.clientY, startX: e.clientX, startY: e.clientY, moved: false };
    if (pointers.size === 2) {
      const p = [...pointers.values()];
      pinchDist = Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y);
    }
  });

  on(canvas, 'pointermove', e => {
    if (!pointers.has(e.pointerId)) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 2) {
      const p = [...pointers.values()];
      const d = Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y);
      simulation.adjustCamera({ zoomFactor: pinchDist / Math.max(d, 1) });
      pinchDist = d;
      if (drag) drag.moved = true;
      return;
    }
    if (!drag) return;
    const dx = e.clientX - drag.x;
    const dy = e.clientY - drag.y;
    if (Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) > 5) drag.moved = true;
    if (modes.orbit) {
      simulation.rockTank(dx, dy);
      simulation.adjustCamera({ yawDelta: -dx * 0.006, pitchDelta: dy * 0.004 });
    }
    if (modes.ripple && !paused) {
      const ndc = pickNdc(e);
      const p = simulation.pickWaterPoint(ndc.x, ndc.y);
      if (p) simulation.disturb(p.x, p.z, 0.12);
    }
    drag.x = e.clientX;
    drag.y = e.clientY;
  });

  on(canvas, 'pointerup', e => {
    pointers.delete(e.pointerId);
    if (drag && !drag.moved && !paused) {
      const ndc = pickNdc(e);
      const p = simulation.pickWaterPoint(ndc.x, ndc.y);
      if (modes.feed) {
        const feedPoint = p ?? simulation.pickFeedPoint(ndc.x, ndc.y);
        simulation.feedAt(feedPoint.x, feedPoint.z);
      }
      if (modes.ripple && p) {
        simulation.disturb(p.x, p.z, 1.3, { scare: 0.6, global: false });
        setHint('漣漪向外擴散、碰壁反射，並逐漸消散。');
      } else if (modes.ripple) {
        setHint('稍微俯視，點擊缸頂的水面來撥水。');
      }
    }
    drag = null;
  });

  on(canvas, 'pointercancel', e => {
    pointers.delete(e.pointerId);
    drag = null;
  });

  on(
    canvas,
    'wheel',
    e => {
      e.preventDefault();
      simulation.adjustCamera({ zoomFactor: Math.exp(e.deltaY * 0.001) });
    },
    { passive: false }
  );

  function refreshModes() {
    for (const name of ['orbit', 'ripple', 'feed']) {
      $('#' + name).setAttribute('aria-pressed', String(modes[name]));
    }
    setHint('動作可複選 · 拖曳旋轉／撥水 · 點擊水面連續投食 · 再按按鈕可關閉。');
  }

  function toggleMode(name) {
    modes[name] = !modes[name];
    if (modes[name] && name !== 'orbit') simulation.adjustCamera({ minPitch: 0.28 });
    refreshModes();
  }

  bindProp($('#orbit'), 'onclick', () => toggleMode('orbit'));
  bindProp($('#ripple'), 'onclick', () => {
    toggleMode('ripple');
    if (modes.ripple && !paused) simulation.disturb(0, 0.3, 1.2);
  });
  bindProp($('#feed'), 'onclick', () => {
    toggleMode('feed');
    if (modes.feed) simulation.feedAt(0, 0.5);
  });

  bindProp($('#auto'), 'onclick', () => {
    autoOrbit = simulation.setAutoOrbit(!autoOrbit);
    $('#auto').setAttribute('aria-pressed', String(autoOrbit));
  });

  bindProp($('#home'), 'onclick', () => {
    resetGestures();
    resize();
    simulation.resetCamera();
    autoOrbit = false;
    $('#auto').setAttribute('aria-pressed', 'false');
    refreshModes();
  });

  bindProp($('#pause'), 'onclick', () => {
    paused = simulation.setPaused(!paused);
    $('#pause').setAttribute('aria-pressed', String(paused));
    $('#pauseLabel').textContent = paused ? '繼續' : '暫停';
    setHint(paused ? '已暫停魚群、水波與水草；仍可拖曳觀賞。' : '魚群與水流繼續運行。');
  });

  bindProp($('#light'), 'onclick', () => {
    night = simulation.setNightMode(!night);
    $('#light').setAttribute('aria-pressed', String(night));
    $('#lightLabel').textContent = night ? '月光' : '日光';
  });

  bindProp($('#flow'), 'oninput', e => {
    simulation.setFlow(Number(e.target.value) / 100);
    $('#flowValue').textContent = e.target.value + '%';
  });

  setupFullscreenFn({
    host,
    button: $('#full'),
    exitButton: $('#exitFull'),
    onChange: () => {
      resetGestures();
      resize();
      raf?.(resize);
    },
    doc,
    win,
  });

  on(canvas, 'keydown', e => {
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', ' ', '+', '-', '='].includes(e.key)) {
      e.preventDefault();
    }
    if (e.key === 'ArrowLeft') {
      simulation.adjustCamera({ yawDelta: -0.15 });
      simulation.rockTank(12, 0);
    }
    if (e.key === 'ArrowRight') {
      simulation.adjustCamera({ yawDelta: 0.15 });
      simulation.rockTank(-12, 0);
    }
    if (e.key === 'ArrowUp') {
      simulation.adjustCamera({ pitchDelta: 0.08 });
      simulation.rockTank(0, 6);
    }
    if (e.key === 'ArrowDown') {
      simulation.adjustCamera({ pitchDelta: -0.08 });
      simulation.rockTank(0, -6);
    }
    if (e.key === ' ') $('#pause').click();
    if (e.key === '+' || e.key === '=') simulation.adjustCamera({ distanceDelta: -1 });
    if (e.key === '-') simulation.adjustCamera({ distanceDelta: 1 });
  });

  let audio = null;
  let gain = null;
  let soundOn = false;
  bindProp($('#sound'), 'onclick', async () => {
    try {
      if (!audio) {
        if (createAudio) {
          const created = createAudio(win);
          audio = created.audio;
          gain = created.gain;
        } else {
          const AudioCtor = win?.AudioContext || win?.webkitAudioContext;
          audio = new AudioCtor();
          gain = createAquariumSound(audio);
        }
      }
      await audio.resume();
      soundOn = !soundOn;
      gain.gain.setTargetAtTime(soundOn ? 0.75 : 0, audio.currentTime, 0.35);
      $('#sound').setAttribute('aria-pressed', String(soundOn));
      setHint(soundOn ? 'Calm Marimba Music & Water Sounds · 柔和馬林巴琴與水流聲' : '音樂與水流聲已關閉。');
    } catch {
      setHint('此瀏覽器目前無法播放音樂，請稍後再試。');
    }
  });

  on(canvas, 'webglcontextlost', e => {
    e.preventDefault();
    setHint('繪圖連線中斷，請重新整理頁面。');
  });

  function syncResidentUI(snap) {
    reefMode = snap.reefMode;
    const foodTypeEl = $('#foodType');
    foodTypeEl.value = snap.foodType;
    foodTypeEl.disabled = snap.allowedFoodTypes.length === 0;
    foodTypeEl.querySelectorAll('option').forEach(o => {
      o.disabled = !snap.allowedFoodTypes.includes(o.value);
    });

    const selectedSet = new Set(snap.selectedSpecies);
    const isPuffer = selectedSet.has('puffer');
    doc.querySelectorAll('[data-species]').forEach(input => {
      input.checked = selectedSet.has(input.dataset.species);
      input.disabled = isPuffer;
    });

    const selectAllEl = $('#selectAllResidents');
    selectAllEl.checked = snap.selectAllState.checked;
    selectAllEl.indeterminate = snap.selectAllState.indeterminate;
    doc.querySelectorAll('[data-select-group]').forEach(input => {
      const keys = input.dataset.selectGroup.split(',');
      const count = keys.filter(k => selectedSet.has(k)).length;
      input.checked = count === keys.length;
      input.indeterminate = count > 0 && count < keys.length;
    });

    $('#residentSummary').textContent = snap.residentSummary;
    $('#residentCount').textContent = `${snap.fishCount} 尾魚 · ${snap.shrimpCount} 隻蝦`;
    $('#fixedResidents').textContent = snap.fixedResidentsLabel;
    $('#residentPicker').hidden = snap.fixedResidents;
    $('#fixedResidents').hidden = !snap.fixedResidents;
    if (snap.fixedResidents) $('#residentPicker').open = false;

    $('#tankConfig').value = snap.tankConfiguration;
    $('#theme').disabled = snap.reefMode;
    $('#theme').value = snap.theme;
    doc.documentElement.dataset.theme = snap.theme;
    doc.documentElement.dataset.residents = snap.residents;
  }

  function selectTheme(value) {
    if (reefMode) return;
    const selected = simulation.setTheme(value);
    $('#theme').value = selected;
    doc.documentElement.dataset.theme = selected;
    try {
      storage?.setItem('aquarium-theme', selected);
    } catch {}
  }

  bindProp($('#theme'), 'onchange', e => selectTheme(e.target.value));
  let remembered = 'classic';
  try {
    remembered = storage?.getItem('aquarium-theme') || 'classic';
  } catch {}
  selectTheme(remembered);

  function updateLighting() {
    const value = Number($('#brightness').value);
    simulation.setLightColor($('#lightColor').value);
    simulation.setBrightness(value / 100);
    $('#brightnessValue').textContent = value + '%';
  }
  bindProp($('#lightColor'), 'onchange', updateLighting);
  bindProp($('#brightness'), 'oninput', updateLighting);

  bindProp($('#selectAllResidents'), 'onchange', e => syncResidentUI(simulation.selectAllResidents(e.target.checked)));
  doc.querySelectorAll('[data-select-group]').forEach(input =>
    on(input, 'change', () =>
      syncResidentUI(simulation.selectResidentGroup(input.dataset.selectGroup.split(','), input.checked))
    )
  );
  doc.querySelectorAll('[data-species]').forEach(input =>
    on(input, 'change', () => syncResidentUI(simulation.toggleSpecies(input.dataset.species, input.checked)))
  );
  bindProp($('#tankConfig'), 'onchange', e => syncResidentUI(simulation.setTankConfiguration(e.target.value)));
  bindProp($('#foodType'), 'onchange', e => {
    simulation.setFoodType(e.target.value);
  });

  syncResidentUI(simulation.setTankConfiguration('community'));

  let previous = null;
  let accumulator = 0;
  let animationId = null;

  function animate(ms) {
    animationId = null;
    if (doc.hidden) return;
    const dt = previous === null ? 0 : Math.min((ms - previous) / 1000, 0.05);
    previous = ms;
    if (!paused) {
      accumulator += dt;
      while (accumulator >= 1 / 90) {
        simulation.step(1 / 90);
        accumulator -= 1 / 90;
      }
      simulation.updateVisuals(dt);
    }
    simulation.updateCameraView(dt);
    simulation.updateFoodVisibility(Math.max(1, host.getBoundingClientRect().height));
    renderer.render(simulation.scene, simulation.camera);
    animationId = raf?.(animate) ?? null;
  }

  on(doc, 'visibilitychange', () => {
    previous = null;
    accumulator = 0;
    if (doc.hidden) {
      if (animationId !== null) caf?.(animationId);
      animationId = null;
      audio?.suspend?.();
    } else {
      if (soundOn) audio?.resume?.().catch(() => {});
      if (animationId === null) animationId = raf?.(animate) ?? null;
    }
  });

  simulation.updateVisuals(0);
  animationId = raf?.(animate) ?? null;

  function destroy() {
    if (animationId !== null) caf?.(animationId);
    animationId = null;
    resetGestures();
    for (const cleanup of cleanups.splice(0)) cleanup();
    resizeObserver?.disconnect?.();
    audio?.suspend?.();
  }

  return {
    simulation,
    renderer,
    modes,
    animate,
    resetGestures,
    resize,
    destroy,
    getActivePointerCount: () => pointers.size,
  };
}

if (typeof document !== 'undefined' && document.querySelector?.('#c')) {
  mountAquariumHost();
}
