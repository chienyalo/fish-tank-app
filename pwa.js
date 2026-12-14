export function mountPwaInstall({
  doc = typeof document !== 'undefined' ? document : undefined,
  win = typeof window !== 'undefined' ? window : undefined,
  nav = typeof navigator !== 'undefined' ? navigator : undefined,
  fetchFn = typeof fetch !== 'undefined' ? fetch : undefined,
  matchMediaFn = win?.matchMedia
    ? (...args) => win.matchMedia(...args)
    : typeof matchMedia !== 'undefined'
      ? matchMedia
      : undefined,
} = {}) {
  const button = doc.querySelector('#installApp');
  const hint = doc.querySelector('#installHint');
  let installPrompt = null;
  let problem = '';

  const installed = () =>
    Boolean(matchMediaFn?.('(display-mode: standalone)')?.matches) || nav.standalone === true;
  const ios =
    /iPad|iPhone|iPod/.test(nav.userAgent || '') ||
    (nav.platform === 'MacIntel' && nav.maxTouchPoints > 1);

  function message(text) {
    hint.hidden = false;
    hint.textContent = text;
  }

  function ready() {
    if (installed()) {
      button.hidden = true;
      return;
    }
    button.hidden = false;
    button.textContent = ios ? '加入主畫面' : installPrompt ? '安裝魚缸' : '安裝魚缸說明';
  }

  function onBeforeInstallPrompt(event) {
    event.preventDefault();
    installPrompt = event;
    problem = '';
    ready();
  }

  function onAppInstalled() {
    button.hidden = true;
    hint.hidden = true;
    installPrompt = null;
  }

  win.addEventListener('beforeinstallprompt', onBeforeInstallPrompt);
  win.addEventListener('appinstalled', onAppInstalled);

  button.onclick = async () => {
    if (installPrompt) {
      const current = installPrompt;
      await current.prompt();
      const choice = await current.userChoice;
      installPrompt = null;
      ready();
      message(
        choice.outcome === 'accepted'
          ? '已送出安裝要求，請查看手機主畫面。'
          : '已取消安裝，可稍後從瀏覽器選單再試。'
      );
      return;
    }
    if (ios) {
      message('請在 Safari 開啟魚缸，點選「分享」→「加入主畫面」。');
      return;
    }
    message(
      problem ||
        '請用一般模式的 Chrome 開啟，登入並重新整理後，查看「⋮」→「加入主畫面」。若仍只有「建立捷徑」，代表瀏覽器尚未允許安裝。'
    );
  };

  async function prepare() {
    ready();
    if (!('serviceWorker' in nav)) {
      problem = '此瀏覽器未提供離線功能，請使用一般模式的 Chrome 開啟。';
      return;
    }
    try {
      // Authenticated Sites require cookies for both the manifest and worker assets.
      const response = await fetchFn('./manifest.webmanifest', {
        credentials: 'include',
        cache: 'no-store',
      });
      const type = response.headers.get('content-type') || '';
      if (!response.ok || response.redirected || type.includes('text/html')) {
        throw new Error('manifest-unavailable');
      }
      const manifest = await response.json();
      if (manifest.display !== 'standalone' || !manifest.icons?.length) {
        throw new Error('manifest-invalid');
      }
      await nav.serviceWorker.register('./sw.js', { updateViaCache: 'none' });
    } catch (error) {
      problem = error.message?.startsWith('manifest')
        ? '瀏覽器無法讀取安裝資訊，請確認已登入魚缸網站後重新整理。'
        : '離線功能未能啟動；若使用無痕模式，請改用一般分頁再試。';
    }
  }

  let loadAttached = false;
  function onLoad() {
    loadAttached = false;
    prepare();
  }

  if (doc.readyState === 'complete') {
    prepare();
  } else {
    loadAttached = true;
    win.addEventListener('load', onLoad, { once: true });
  }

  function destroy() {
    win.removeEventListener('beforeinstallprompt', onBeforeInstallPrompt);
    win.removeEventListener('appinstalled', onAppInstalled);
    if (loadAttached) {
      win.removeEventListener('load', onLoad);
      loadAttached = false;
    }
    button.onclick = null;
  }

  return { prepare, destroy };
}

if (typeof document !== 'undefined' && typeof window !== 'undefined') {
  mountPwaInstall();
}
