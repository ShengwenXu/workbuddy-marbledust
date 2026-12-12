#!/usr/bin/env node
// WorkBuddy MarbleDust: Cross-Platform CDP Injection Daemon (Node >= 20, zero dependencies)
//
// Modes:
//   --watch   Watch WorkBuddy renderer targets and live-reload theme/asset changes (default)
//   --once    Inject once into currently active WorkBuddy renderer page(s) and exit
//   --verify  Verify skin and particle canvas are active (exit code 2 on failure)
//   --remove  Cleanly remove injected DOM, styles, and WebGL resources from active pages
//
// Required flags: --port <number> --theme-dir <path> --assets-dir <path>

import { readFileSync, realpathSync, statSync, watch } from 'node:fs';
import { extname, join, resolve, sep } from 'node:path';

const VERSION = '1.3.0';
const MAX_SINGLE_IMAGE_BYTES = 16 * 1024 * 1024;
const MAX_TOTAL_IMAGE_BYTES = 24 * 1024 * 1024;
const GLOBAL_KEY = '__WBMD__';

function fail(msg, code = 1) {
  console.error(`[marbledust-injector][error] ${msg}`);
  process.exit(code);
}

function log(msg) {
  console.log(`[marbledust-injector ${new Date().toISOString()}] ${msg}`);
}

function parseArgs(argv) {
  const args = { mode: 'watch', port: null, themeDir: null, assetsDir: null };
  for (let i = 2; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--watch' || a === '--once' || a === '--verify' || a === '--remove') {
      args.mode = a.slice(2);
    } else if (a === '--port') {
      args.port = Number(argv[++i]);
    } else if (a === '--theme-dir') {
      args.themeDir = argv[++i];
    } else if (a === '--assets-dir') {
      args.assetsDir = argv[++i];
    } else {
      fail(`Unknown argument: ${a}`);
    }
  }
  if (!args.port || !Number.isInteger(args.port) || args.port < 1024 || args.port > 65535) {
    fail('Missing or invalid --port (must be 1024-65535)');
  }
  if (!args.themeDir || !args.assetsDir) {
    fail('Missing required arguments: --theme-dir and --assets-dir');
  }
  return args;
}

const args = parseArgs(process.argv);
const THEME_DIR = resolve(args.themeDir);
const ASSETS_DIR = resolve(args.assetsDir);
const SCULPTURES_DIR = resolve(ASSETS_DIR, 'sculptures');
const CDP_BASE = `http://127.0.0.1:${args.port}`;

const MIME_MAP = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
};

function assertWithin(baseDir, targetPath, label) {
  const realBase = realpathSync(baseDir);
  const realTarget = realpathSync(targetPath);
  const cmpBase = process.platform === 'win32' ? realBase.toLowerCase() : realBase;
  const cmpTarget = process.platform === 'win32' ? realTarget.toLowerCase() : realTarget;
  if (cmpTarget !== cmpBase && !cmpTarget.startsWith(cmpBase + sep)) {
    fail(`${label} escapes allowed directory`);
  }
  return realTarget;
}

function resolveImageToDataUrl(srcSpec) {
  if (typeof srcSpec !== 'string' || !srcSpec.trim()) {
    fail('Invalid empty image src in theme.json');
  }

  let filePath;
  let allowedBase;
  if (srcSpec.startsWith('@sculptures/')) {
    const rel = srcSpec.slice('@sculptures/'.length);
    if (!/^[\w.-]+$/.test(rel)) fail(`Illegal sculpture filename: ${rel}`);
    filePath = join(SCULPTURES_DIR, rel);
    allowedBase = SCULPTURES_DIR;
  } else {
    if (!/^[\w.-]+$/.test(srcSpec)) fail(`Illegal theme image filename: ${srcSpec}`);
    filePath = join(THEME_DIR, srcSpec);
    allowedBase = THEME_DIR;
  }

  const real = assertWithin(allowedBase, filePath, `Image ${srcSpec}`);
  const st = statSync(real);
  if (st.size > MAX_SINGLE_IMAGE_BYTES) {
    fail(`Image exceeds 16MB limit: ${srcSpec} (${(st.size / 1048576).toFixed(1)}MB)`);
  }
  const ext = extname(real).toLowerCase();
  const mime = MIME_MAP[ext];
  if (!mime) fail(`Unsupported image extension: ${ext}`);

  const buf = readFileSync(real);
  return {
    bytes: buf.length,
    dataUrl: `data:${mime};base64,${buf.toString('base64')}`,
  };
}

function loadThemeBundle() {
  const cfgPath = join(THEME_DIR, 'theme.json');
  let theme;
  try {
    theme = JSON.parse(readFileSync(cfgPath, 'utf8'));
  } catch (err) {
    fail(`Failed to read theme.json: ${err.message}`);
  }

  let rawImages = [];
  if (Array.isArray(theme.images) && theme.images.length > 0) {
    rawImages = theme.images;
  } else if (typeof theme.image === 'string' && theme.image.trim()) {
    const art = theme.art || {};
    rawImages = [{
      src: theme.image,
      title: theme.name || 'Custom',
      positionX: typeof art.focusX === 'number' ? Math.round(art.focusX * 100) : 50,
      positionY: typeof art.focusY === 'number' ? Math.round(art.focusY * 100) : 50,
      zoom: 1.15,
      focusX: typeof art.focusX === 'number' ? Math.round(art.focusX * 100) : 50,
      mobileZoom: 1.02,
    }];
  } else {
    fail('theme.json must define a non-empty images[] array or image field');
  }

  let totalBytes = 0;
  const resolvedImages = rawImages.map((item, idx) => {
    const { bytes, dataUrl } = resolveImageToDataUrl(item.src);
    totalBytes += bytes;
    if (totalBytes > MAX_TOTAL_IMAGE_BYTES) {
      fail(`Total theme image payload exceeds 24MB limit (${(totalBytes / 1048576).toFixed(1)}MB)`);
    }
    return {
      src: dataUrl,
      title: item.title || `Sculpture ${idx + 1}`,
      positionX: item.positionX != null ? item.positionX : 50,
      positionY: item.positionY != null ? item.positionY : 50,
      zoom: item.zoom != null ? item.zoom : 1.18,
      focusX: item.focusX != null ? item.focusX : 50,
      mobileZoom: item.mobileZoom != null ? item.mobileZoom : 1.02,
    };
  });

  return { theme, images: resolvedImages, totalBytes };
}

function buildPayload() {
  const { theme, images, totalBytes } = loadThemeBundle();
  const css = readFileSync(join(ASSETS_DIR, 'skin.css'), 'utf8');
  const engineSrc = readFileSync(join(ASSETS_DIR, 'particle-engine.js'), 'utf8');
  const rendererSrc = readFileSync(join(ASSETS_DIR, 'renderer-inject.js'), 'utf8');
  const revision = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

  const mainSrc = rendererSrc
    .replaceAll('__WBMD_CSS__', JSON.stringify(css))
    .replaceAll('__WBMD_ENGINE_SRC__', JSON.stringify(engineSrc))
    .replaceAll('__WBMD_THEME__', JSON.stringify(theme))
    .replaceAll('__WBMD_IMAGES__', JSON.stringify(images))
    .replaceAll('__WBMD_REVISION__', JSON.stringify(revision))
    .replaceAll('__WBMD_VERSION__', JSON.stringify(VERSION));

  const earlyWrapped = `(function(){var K=${JSON.stringify(GLOBAL_KEY + '_early')};var rev=${JSON.stringify(revision)};
if(window[K]===rev)return;window[K]=rev;
var SRC=${JSON.stringify(mainSrc)};
var run=function(){if(!document.documentElement||!document.body)return false;try{(0,eval)(SRC);}catch(e){console.error('[marbledust]',e);}return true;};
if(!run()){
  var obs=new MutationObserver(function(){if(run())obs.disconnect();});
  document.addEventListener('readystatechange',function(){run();});
  if(document.documentElement)obs.observe(document.documentElement,{childList:true,subtree:true});
  setTimeout(function(){obs.disconnect();run();},15000);
}})();`;

  return { main: mainSrc, early: earlyWrapped, revision, theme, imageCount: images.length, totalBytes };
}

async function listPageTargets() {
  let list;
  try {
    const res = await fetch(`${CDP_BASE}/json/list`, { signal: AbortSignal.timeout(3000) });
    list = await res.json();
  } catch {
    return null;
  }
  if (!Array.isArray(list)) return null;
  return list.filter((t) =>
    t.type === 'page' &&
    typeof t.url === 'string' &&
    t.url.startsWith('file://') &&
    /\/renderer\/index\.html/i.test(t.url) &&
    typeof t.webSocketDebuggerUrl === 'string' &&
    /^ws:\/\/127\.0\.0\.1:\d+\/devtools\/page\/[\w-]+$/.test(t.webSocketDebuggerUrl)
  );
}

class CdpSession {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.nextId = 1;
    this.pending = new Map();
    this.closed = false;
    this.ready = new Promise((res, rej) => {
      this.ws.onopen = res;
      this.ws.onerror = () => rej(new Error('WebSocket connection failed'));
    });
    this.ws.onmessage = (ev) => {
      let msg;
      try { msg = JSON.parse(ev.data); } catch { return; }
      if (msg.id && this.pending.has(msg.id)) {
        const { res, rej } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) rej(new Error(msg.error.message || 'CDP error'));
        else res(msg.result);
      }
    };
    this.ws.onclose = () => {
      this.closed = true;
      for (const { rej } of this.pending.values()) rej(new Error('CDP socket closed'));
      this.pending.clear();
    };
  }

  async send(method, params = {}, timeoutMs = 20000) {
    if (this.closed) throw new Error('CDP session closed');
    const id = this.nextId++;
    const p = new Promise((res, rej) => {
      this.pending.set(id, { res, rej });
      setTimeout(() => {
        if (this.pending.has(id)) {
          this.pending.delete(id);
          rej(new Error(`${method} timeout`));
        }
      }, timeoutMs);
    });
    this.ws.send(JSON.stringify({ id, method, params }));
    return p;
  }

  async evaluate(expression, timeoutMs = 45000) {
    const r = await this.send('Runtime.evaluate', {
      expression,
      returnByValue: true,
      awaitPromise: true,
    }, timeoutMs);
    if (r.exceptionDetails) {
      throw new Error(`Runtime exception: ${r.exceptionDetails.text || 'unknown'}`);
    }
    return r.result?.value;
  }

  close() {
    try { this.ws.close(); } catch {}
    this.closed = true;
  }
}

async function applyToTarget(target, payload) {
  const s = new CdpSession(target.webSocketDebuggerUrl);
  try {
    await s.ready;
    await s.send('Page.enable');
    await s.send('Runtime.enable');
    await s.send('Page.addScriptToEvaluateOnNewDocument', { source: payload.early }, 30000);
    await s.evaluate(payload.early, 60000);
    return true;
  } finally {
    s.close();
  }
}

const VERIFY_EXPR = `(function(){
  var bg = document.getElementById('wb-marbledust-bg');
  var st = document.getElementById('wb-marbledust-style');
  var cv = bg ? bg.querySelector('canvas.wbmd-canvas') : null;
  return JSON.stringify({
    hasClass: document.documentElement.classList.contains('wb-marbledust'),
    hasStyle: !!st,
    hasBg: !!bg,
    hasCanvas: !!cv,
    bgPointerEvents: bg ? getComputedStyle(bg).pointerEvents : null,
    mode: document.documentElement.getAttribute('data-wb-skin-mode') || null,
    renderer: window.__WBMD__ && window.__WBMD__.renderer || null,
    revision: window.__WBMD__ && window.__WBMD__.revision || null,
    theme: window.__WBMD__ && window.__WBMD__.theme && window.__WBMD__.theme.id || null
  });
})()`;

async function verifyTargets(targets) {
  const results = [];
  for (const t of targets) {
    const s = new CdpSession(t.webSocketDebuggerUrl);
    try {
      await s.ready;
      await s.send('Runtime.enable');
      const raw = await s.evaluate(VERIFY_EXPR);
      const v = JSON.parse(raw);
      v.ok = Boolean(v.hasClass && v.hasStyle && v.hasBg && v.hasCanvas && v.bgPointerEvents === 'none');
      results.push({ url: t.url, ...v });
    } catch (e) {
      results.push({ url: t.url, ok: false, error: e.message });
    } finally {
      s.close();
    }
  }
  return results;
}

async function removeFromTargets(targets) {
  let n = 0;
  for (const t of targets) {
    const s = new CdpSession(t.webSocketDebuggerUrl);
    try {
      await s.ready;
      await s.send('Runtime.enable');
      await s.evaluate(`(function(){
        try { window.__WBMD__ && window.__WBMD__.remove && window.__WBMD__.remove(); } catch (_) {}
        try { window.__WBPS__ && window.__WBPS__.remove && window.__WBPS__.remove(); } catch (_) {}
        ['wb-marbledust-bg','wb-marbledust-switcher','wb-marbledust-style','wb-particle-bg','wb-particle-switcher','wb-particle-skin-style'].forEach(function(id){
          var el = document.getElementById(id); if (el) el.remove();
        });
        document.documentElement.classList.remove('wb-marbledust', 'wb-particle-skin');
        document.documentElement.removeAttribute('data-wb-skin-mode');
        document.documentElement.removeAttribute('data-wb-glass');
        return true;
      })()`);
      n++;
    } catch (e) {
      log(`Cleanup failed for ${t.url}: ${e.message}`);
    } finally {
      s.close();
    }
  }
  return n;
}

async function main() {
  const payload = buildPayload();
  log(`theme=${payload.theme.id} images=${payload.imageCount} bytes=${(payload.totalBytes / 1024).toFixed(0)}KB rev=${payload.revision} mode=${args.mode} port=${args.port}`);

  if (args.mode === 'once') {
    const targets = await listPageTargets();
    if (!targets || targets.length === 0) fail('No WorkBuddy renderer page discovered on CDP port', 2);
    let ok = 0;
    for (const t of targets) {
      try { await applyToTarget(t, payload); ok++; } catch (e) { log(`Injection failed: ${e.message}`); }
    }
    log(`Injected ${ok}/${targets.length} page(s)`);
    process.exit(ok > 0 ? 0 : 2);
  }

  if (args.mode === 'verify') {
    const targets = await listPageTargets();
    if (!targets || targets.length === 0) fail('No WorkBuddy renderer page discovered on CDP port', 2);
    const results = await verifyTargets(targets);
    for (const r of results) log(`verify ${r.ok ? 'OK' : 'FAIL'} ${JSON.stringify(r)}`);
    process.exit(results.every((r) => r.ok) ? 0 : 2);
  }

  if (args.mode === 'remove') {
    const targets = (await listPageTargets()) || [];
    const n = await removeFromTargets(targets);
    log(`Cleaned ${n} page(s)`);
    process.exit(0);
  }

  // Watch daemon mode
  const applied = new Map();
  let current = payload;

  const refreshPayload = () => {
    try {
      current = buildPayload();
      log(`Hot-reloaded theme=${current.theme.id} images=${current.imageCount} rev=${current.revision}`);
      applied.clear();
    } catch (e) {
      log(`Theme reload failed (keeping previous): ${e.message}`);
    }
  };

  let debounce = null;
  const scheduleRefresh = () => {
    clearTimeout(debounce);
    debounce = setTimeout(refreshPayload, 450);
  };

  try { watch(THEME_DIR, { recursive: false }, scheduleRefresh); } catch {}
  try { watch(ASSETS_DIR, { recursive: false }, scheduleRefresh); } catch {}

  let ticking = false;
  const tick = async () => {
    if (ticking) return;
    ticking = true;
    try {
      const targets = await listPageTargets();
      if (!targets) return;
      const alive = new Set(targets.map((t) => t.id));
      for (const id of applied.keys()) {
        if (!alive.has(id)) applied.delete(id);
      }
      for (const t of targets) {
        if (applied.get(t.id) === current.revision) continue;
        try {
          await applyToTarget(t, current);
          applied.set(t.id, current.revision);
          log(`Injected target ${t.id} rev=${current.revision}`);
        } catch (e) {
          log(`Injection failed (will retry): ${e.message}`);
        }
      }
    } finally {
      ticking = false;
    }
  };

  log('Entered watch daemon mode');
  await tick();
  const timer = setInterval(tick, 1200);
  const shutdown = () => {
    clearInterval(timer);
    log('Watch daemon shutting down');
    process.exit(0);
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

main().catch((e) => fail(e.stack || e.message));
