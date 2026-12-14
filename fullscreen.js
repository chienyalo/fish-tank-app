const MAX_TAP_MOVE_PX = 10;
const DOUBLE_TAP_WINDOW_MS = 330;
const DOUBLE_TAP_DISTANCE_PX = 28;

export function setupFullscreen({
  host,
  button,
  exitButton,
  onChange = () => {},
  doc = document,
  win = window,
}) {
  let immersive = false;
  let savedY = 0;
  let lastTap = null;
  let down = null;

  const isNativeFullscreen = () => Boolean(doc.fullscreenElement || doc.webkitFullscreenElement);
  const isViewingFullscreen = () => immersive || isNativeFullscreen();

  function sync() {
    onChange();
    const active = isViewingFullscreen();
    exitButton.hidden = true;
    button.setAttribute('aria-pressed', String(active));
    button.setAttribute('aria-label', active ? '退出全螢幕觀賞' : '全螢幕觀賞');
  }

  function enterImmersiveFallback() {
    savedY = win.scrollY;
    immersive = true;
    host.classList.add('immersive');
    doc.body.classList.add('viewing-immersive');
    sync();
    host.querySelector?.('canvas')?.focus();
  }

  function clearImmersiveFallback() {
    if (!immersive) return;
    immersive = false;
    host.classList.remove('immersive');
    doc.body.classList.remove('viewing-immersive');
    win.scrollTo(0, savedY);
    sync();
    button.focus();
  }

  async function exit() {
    if (isNativeFullscreen()) {
      try {
        await (doc.exitFullscreen?.() || doc.webkitExitFullscreen?.());
      } catch {}
    }
    clearImmersiveFallback();
    sync();
  }

  async function enter() {
    if (isViewingFullscreen()) {
      await exit();
      return;
    }
    const request = host.requestFullscreen || host.webkitRequestFullscreen;
    if (request) {
      try {
        await request.call(host);
        if (isNativeFullscreen()) {
          sync();
          return;
        }
      } catch {}
    }
    enterImmersiveFallback();
  }

  function onPointerDown(event) {
    down = { x: event.clientX, y: event.clientY, id: event.pointerId };
  }

  function onPointerUp(event) {
    if (
      !isViewingFullscreen() ||
      event.pointerType !== 'touch' ||
      !down ||
      down.id !== event.pointerId ||
      Math.hypot(event.clientX - down.x, event.clientY - down.y) > MAX_TAP_MOVE_PX
    ) {
      lastTap = null;
      return;
    }
    const now = Date.now();
    if (
      lastTap &&
      now - lastTap.time < DOUBLE_TAP_WINDOW_MS &&
      Math.hypot(event.clientX - lastTap.x, event.clientY - lastTap.y) < DOUBLE_TAP_DISTANCE_PX
    ) {
      event.preventDefault();
      event.stopImmediatePropagation();
      lastTap = null;
      exit();
    } else {
      lastTap = { time: now, x: event.clientX, y: event.clientY };
    }
  }

  function onDoubleClick() {
    if (isViewingFullscreen()) exit();
  }

  function onKeyDown(event) {
    if (event.key === 'Escape' && immersive) {
      event.preventDefault();
      exit();
    }
  }

  function destroy() {
    host.removeEventListener('pointerdown', onPointerDown);
    host.removeEventListener('pointerup', onPointerUp, true);
    host.removeEventListener('dblclick', onDoubleClick);
    doc.removeEventListener('fullscreenchange', sync);
    doc.removeEventListener('webkitfullscreenchange', sync);
    doc.removeEventListener('keydown', onKeyDown);
    if (button.onclick === enter) button.onclick = null;
    if (exitButton.onclick === exit) exitButton.onclick = null;
    lastTap = null;
    down = null;
  }

  host.addEventListener('pointerdown', onPointerDown);
  host.addEventListener('pointerup', onPointerUp, true);
  host.addEventListener('dblclick', onDoubleClick);
  button.onclick = enter;
  exitButton.onclick = exit;
  doc.addEventListener('fullscreenchange', sync);
  doc.addEventListener('webkitfullscreenchange', sync);
  doc.addEventListener('keydown', onKeyDown);

  sync();

  return {
    enter,
    exit,
    destroy,
    get immersive() {
      return immersive;
    },
  };
}
