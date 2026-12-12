#!/usr/bin/env node
// WorkBuddy MarbleDust: Unified Cross-Platform CLI (macOS & Windows)
// Zero third-party dependencies (Node.js >= 20)

import { execFileSync, spawn } from 'node:child_process';
import {
  chmodSync,
  copyFileSync,
  cpSync,
  existsSync,
  mkdirSync,
  openSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { homedir } from 'node:os';
import { dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  DEFAULT_PORT,
  ensureStateDirs,
  findWorkBuddyApp,
  getStatePaths,
  IS_MAC,
  IS_WIN,
  isCdpAlive,
  isInjectorRunning,
  isWorkBuddyRunning,
  launchWorkBuddy,
  quitWorkBuddy,
  readState,
  sleep,
  startInjectorDaemon,
  stopInjector,
  verifyPortOwner,
  verifyWorkBuddySignature,
  waitForCdp,
  writeState,
} from './scripts/lib/platform.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const ROOT_DIR = __dirname;
const ASSETS_DIR = join(ROOT_DIR, 'assets');
const PRESETS_DIR = join(ROOT_DIR, 'themes');
const INJECTOR_PATH = join(ROOT_DIR, 'scripts', 'injector.mjs');
const DEFAULT_THEME_ID = 'gallery-monochrome';

function parseCli(argv) {
  const args = argv.slice(2);
  const cmd = args[0] && !args[0].startsWith('-') ? args.shift() : 'help';
  const opts = {};
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === '--json') opts.json = true;
    else if (a === '--no-restart') opts.noRestart = true;
    else if (a === '--detached') opts.detached = true;
    else if (a === '--internal-worker') opts.internalWorker = true;
    else if (a === '--skip-verify') opts.skipVerify = true;
    else if (a === '--id' || a === '--theme') opts.id = args[++i];
    else if (a === '--image') opts.image = args[++i];
    else if (a === '--name') opts.name = args[++i];
    else if (a === '--port') opts.port = Number(args[++i]);
    else if (a === '--delay-ms') opts.delayMs = Number(args[++i]);
    else if (a === '--help' || a === '-h') return { cmd: 'help', opts };
    else {
      console.error(`[workbuddy-marbledust] Unknown option: ${a}`);
      process.exit(1);
    }
  }
  return { cmd, opts };
}

function out(opts, payload, humanLines) {
  if (opts.json) {
    console.log(JSON.stringify(payload, null, 2));
  } else {
    for (const line of humanLines) console.log(line);
  }
}

function fail(opts, message, extra = {}) {
  if (opts.json) {
    console.log(JSON.stringify({ ok: false, error: message, ...extra }, null, 2));
  } else {
    console.error(`[workbuddy-marbledust][error] ${message}`);
  }
  process.exit(1);
}

function seedPresets(paths) {
  ensureStateDirs(paths);
  if (!existsSync(PRESETS_DIR)) return;
  for (const entry of readdirSync(PRESETS_DIR, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const srcDir = join(PRESETS_DIR, entry.name);
    const srcJson = join(srcDir, 'theme.json');
    if (!existsSync(srcJson)) continue;
    const dstDir = join(paths.themesDir, entry.name);
    mkdirSync(dstDir, { recursive: true });
    cpSync(srcDir, dstDir, { recursive: true, force: true });
  }
}

function listAvailableThemes(paths) {
  seedPresets(paths);
  const items = [];
  if (!existsSync(paths.themesDir)) return items;
  for (const entry of readdirSync(paths.themesDir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const cfgPath = join(paths.themesDir, entry.name, 'theme.json');
    if (!existsSync(cfgPath)) continue;
    try {
      const cfg = JSON.parse(readFileSync(cfgPath, 'utf8'));
      items.push({
        id: cfg.id || entry.name,
        name: cfg.name || entry.name,
        description: cfg.description || '',
        imageCount: Array.isArray(cfg.images) ? cfg.images.length : (cfg.image ? 1 : 0),
        dir: join(paths.themesDir, entry.name),
      });
    } catch {}
  }
  return items.sort((a, b) => (a.id === DEFAULT_THEME_ID ? -1 : b.id === DEFAULT_THEME_ID ? 1 : a.id.localeCompare(b.id)));
}

function publishThemeDir(srcThemeDir, paths) {
  if (!existsSync(join(srcThemeDir, 'theme.json'))) {
    throw new Error(`Theme missing theme.json: ${srcThemeDir}`);
  }
  // On Windows, fs.watch() in injector.mjs holds a handle on liveThemeDir, so renaming the directory
  // throws EPERM/EBUSY. Update contents in-place atomically via theme.json.tmp -> theme.json instead.
  if (IS_WIN) {
    mkdirSync(paths.liveThemeDir, { recursive: true });
    for (const entry of readdirSync(paths.liveThemeDir, { withFileTypes: true })) {
      if (entry.name === 'theme.json') continue;
      rmSync(join(paths.liveThemeDir, entry.name), { recursive: true, force: true });
    }
    for (const entry of readdirSync(srcThemeDir, { withFileTypes: true })) {
      if (entry.name === 'theme.json') continue;
      cpSync(join(srcThemeDir, entry.name), join(paths.liveThemeDir, entry.name), { recursive: true, force: true });
    }
    const tmpJson = join(paths.liveThemeDir, `.theme-${Date.now()}.json.tmp`);
    copyFileSync(join(srcThemeDir, 'theme.json'), tmpJson);
    renameSync(tmpJson, join(paths.liveThemeDir, 'theme.json'));
    return;
  }

  const tmpDir = join(paths.root, `.theme-tmp-${Date.now()}`);
  const oldDir = join(paths.root, `.theme-old-${Date.now()}`);
  rmSync(tmpDir, { recursive: true, force: true });
  cpSync(srcThemeDir, tmpDir, { recursive: true });
  if (existsSync(paths.liveThemeDir)) {
    renameSync(paths.liveThemeDir, oldDir);
  }
  renameSync(tmpDir, paths.liveThemeDir);
  rmSync(oldDir, { recursive: true, force: true });
}

function runInjectorSync(mode, port, paths) {
  try {
    const stdout = execFileSync(process.execPath, [
      INJECTOR_PATH,
      `--${mode}`,
      '--port', String(port),
      '--theme-dir', paths.liveThemeDir,
      '--assets-dir', ASSETS_DIR,
    ], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
    });
    return { ok: true, stdout: stdout.trim() };
  } catch (err) {
    return {
      ok: false,
      stdout: (err.stdout || '').toString().trim(),
      stderr: (err.stderr || '').toString().trim(),
    };
  }
}

function spawnDetachedSelf(subcommand, opts, paths) {
  ensureStateDirs(paths);
  const childArgs = [__filename, subcommand, '--internal-worker', '--delay-ms', String(opts.delayMs || 1800)];
  if (opts.id) childArgs.push('--id', opts.id);
  if (opts.port) childArgs.push('--port', String(opts.port));
  if (opts.noRestart) childArgs.push('--no-restart');
  if (opts.skipVerify) childArgs.push('--skip-verify');

  writeFileSync(paths.detachedLog, `[${new Date().toISOString()}] Scheduled detached ${subcommand}\n`);
  const logFd = openSync(paths.detachedLog, 'a');
  const child = spawn(process.execPath, childArgs, {
    detached: true,
    stdio: ['ignore', logFd, logFd],
    windowsHide: true,
  });
  child.unref();

  out(opts, {
    ok: true,
    detached: true,
    command: subcommand,
    workerPid: child.pid,
    logFile: paths.detachedLog,
  }, [
    `[workbuddy-marbledust] Detached ${subcommand} scheduled (PID ${child.pid}).`,
    `WorkBuddy will restart in ~1.8s. Log: ${paths.detachedLog}`,
  ]);
}

async function cmdDoctor(opts) {
  const paths = ensureStateDirs(getStatePaths());
  const nodeMajor = Number(process.versions.node.split('.')[0]);
  const app = findWorkBuddyApp();
  const sig = app ? verifyWorkBuddySignature(app, { skipVerify: opts.skipVerify }) : null;
  const state = readState(paths);
  const port = state?.port || DEFAULT_PORT;
  const cdpAlive = await isCdpAlive(port);
  const injectorActive = isInjectorRunning(paths);
  const themes = listAvailableThemes(paths);

  const report = {
    ok: Boolean(nodeMajor >= 20 && app && sig?.ok),
    platform: process.platform,
    nodeVersion: process.version,
    nodeOk: nodeMajor >= 20,
    workBuddyFound: Boolean(app),
    workBuddy: app,
    signature: sig,
    workBuddyRunning: app ? isWorkBuddyRunning(app) : false,
    cdpPort: port,
    cdpAlive,
    injectorRunning: injectorActive,
    stateDir: paths.root,
    presetCount: themes.length,
    recommendedStart: IS_WIN ? 'node cli.mjs start' : 'node cli.mjs start',
  };

  out(opts, report, [
    '== WorkBuddy MarbleDust Doctor ==',
    `Platform:   ${report.platform}`,
    `Node.js:    ${report.nodeVersion} (${report.nodeOk ? 'OK' : 'Need >= 20'})`,
    `WorkBuddy:  ${app ? `${app.appPath} (v${app.version})` : 'NOT FOUND (set WBMD_APP_PATH)'}`,
    `Signature:  ${sig ? `${sig.ok ? 'OK' : 'FAIL'} (${sig.detail})` : 'N/A'}`,
    `Running:    ${report.workBuddyRunning ? 'Yes' : 'No'}`,
    `CDP (${port}): ${cdpAlive ? 'Listening' : 'Closed'}`,
    `Injector:   ${injectorActive ? 'Running' : 'Stopped'}`,
    `State Dir:  ${paths.root}`,
    `Presets:    ${themes.map((t) => t.id).join(', ')}`,
  ]);
  if (!report.ok) process.exit(1);
}

async function cmdStart(opts) {
  const paths = ensureStateDirs(getStatePaths());

  if (opts.detached && !opts.internalWorker) {
    spawnDetachedSelf('start', opts, paths);
    return;
  }
  if (opts.internalWorker && opts.delayMs > 0) {
    await sleep(opts.delayMs);
  }

  const nodeMajor = Number(process.versions.node.split('.')[0]);
  if (nodeMajor < 20) {
    fail(opts, `Node.js >= 20 is required (current: ${process.version})`);
  }

  const app = findWorkBuddyApp();
  if (!app) {
    fail(opts, IS_MAC
      ? 'WorkBuddy.app not found in /Applications or ~/Applications. Set WBMD_APP_PATH to specify manually.'
      : 'WorkBuddy.exe not found in default Windows install paths. Set WBMD_APP_PATH to specify manually.');
  }

  const sig = verifyWorkBuddySignature(app, { skipVerify: opts.skipVerify });
  if (!sig.ok) {
    fail(opts, `${sig.detail}. Pass --skip-verify if you explicitly want to bypass signature check.`);
  }

  seedPresets(paths);

  // Select theme
  const requestedId = opts.id || null;
  if (requestedId) {
    const targetDir = join(paths.themesDir, requestedId);
    if (!existsSync(join(targetDir, 'theme.json'))) {
      fail(opts, `Theme not found: ${requestedId}. Run "node cli.mjs list" to inspect available themes.`);
    }
    publishThemeDir(targetDir, paths);
  } else if (!existsSync(join(paths.liveThemeDir, 'theme.json'))) {
    const defDir = join(paths.themesDir, DEFAULT_THEME_ID);
    publishThemeDir(defDir, paths);
  }

  const liveTheme = JSON.parse(readFileSync(join(paths.liveThemeDir, 'theme.json'), 'utf8'));
  const prevState = readState(paths);
  const port = opts.port || prevState?.port || DEFAULT_PORT;

  const running = isWorkBuddyRunning(app);
  if (running) {
    const alive = await isCdpAlive(port);
    const owned = alive && verifyPortOwner(port, app);
    if (!owned) {
      if (opts.noRestart) {
        fail(opts, `WorkBuddy is running without CDP on port ${port}. Quit WorkBuddy or omit --no-restart.`);
      }
      if (!opts.json) console.log('[workbuddy-marbledust] Restarting WorkBuddy with loopback CDP enabled...');
      await quitWorkBuddy(app);
    }
  }

  if (!isWorkBuddyRunning(app)) {
    if (!opts.json) console.log(`[workbuddy-marbledust] Launching WorkBuddy (127.0.0.1:${port})...`);
    launchWorkBuddy(app, { port });
  }

  const ready = await waitForCdp(port, app, 45);
  if (!ready) {
    fail(opts, `Timed out waiting for WorkBuddy CDP on 127.0.0.1:${port} (45s)`);
  }

  if (isInjectorRunning(paths)) {
    await stopInjector(paths);
  }

  const injectorPid = startInjectorDaemon({
    injectorPath: INJECTOR_PATH,
    port,
    themeDir: paths.liveThemeDir,
    assetsDir: ASSETS_DIR,
    paths,
  });

  writeState({
    schemaVersion: 2,
    platform: process.platform,
    port,
    injectorPid,
    appPath: app.appPath,
    appVersion: app.version,
    themeId: liveTheme.id,
    startedAt: new Date().toISOString(),
    status: 'active',
  }, paths);

  // Verify injection (retry once for slow renderer boot)
  await sleep(2200);
  let verify = runInjectorSync('verify', port, paths);
  if (!verify.ok) {
    await sleep(4500);
    verify = runInjectorSync('verify', port, paths);
  }
  if (!verify.ok) {
    fail(opts, `Skin verification failed. Inspect log: ${paths.injectorLog}`, {
      logFile: paths.injectorLog,
      verifyStderr: verify.stderr,
    });
  }

  out(opts, {
    ok: true,
    status: 'active',
    platform: process.platform,
    port,
    injectorPid,
    themeId: liveTheme.id,
    themeName: liveTheme.name,
    appPath: app.appPath,
    logFile: paths.injectorLog,
  }, [
    `[workbuddy-marbledust] Active! Theme: ${liveTheme.id} (${liveTheme.name})`,
    `  CDP:      127.0.0.1:${port}`,
    `  Injector: PID ${injectorPid}`,
    `  Log:      ${paths.injectorLog}`,
    '  Shortcuts inside WorkBuddy: [ / ] switch sculpture, click pill to switch mode or pause.',
    '  Switch theme: node cli.mjs switch --id <theme-id> | Restore: node cli.mjs restore',
  ]);
}

async function cmdSwitch(opts) {
  const paths = ensureStateDirs(getStatePaths());
  seedPresets(paths);

  let themeId = opts.id || '';

  if (opts.image) {
    const imgPath = resolve(opts.image);
    if (!existsSync(imgPath)) fail(opts, `Image file not found: ${imgPath}`);
    const st = statSync(imgPath);
    if (st.size > 50 * 1024 * 1024) fail(opts, 'Source image exceeds 50MB limit');

    const stamp = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14);
    themeId = `custom-${stamp}`;
    const destDir = join(paths.themesDir, themeId);
    mkdirSync(destDir, { recursive: true });

    const ext = extname(imgPath).toLowerCase();
    let destImage = 'background.jpg';
    if (IS_MAC && (ext !== '.jpg' && ext !== '.jpeg' || st.size > 8 * 1024 * 1024)) {
      try {
        execFileSync('sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', '86', '-Z', '2200', imgPath, '--out', join(destDir, destImage)], {
          stdio: 'ignore',
        });
      } catch {
        destImage = `background${ext || '.png'}`;
        copyFileSync(imgPath, join(destDir, destImage));
      }
    } else if (['.png', '.jpg', '.jpeg', '.webp'].includes(ext)) {
      destImage = `background${ext}`;
      copyFileSync(imgPath, join(destDir, destImage));
    } else {
      fail(opts, `Unsupported image format: ${ext}. Use PNG, JPG, JPEG, or WebP.`);
    }

    const prepSize = statSync(join(destDir, destImage)).size;
    if (prepSize > 16 * 1024 * 1024) {
      fail(opts, 'Prepared image exceeds 16MB limit; please downscale image first.');
    }

    const customTheme = {
      schemaVersion: 2,
      id: themeId,
      name: opts.name || '自定义单色粒子图',
      description: '用户导入的自定义图片，自动转换为实时 WebGL 单色粒子云背景。',
      appearance: 'dark',
      ui: { glassStyle: 'sheer', switcherPosition: 'bottom-right' },
      particle: {
        enabled: true,
        particleCount: 145000,
        particleSize: 1.72,
        particleOpacity: 0.95,
        underlayOpacityDark: 0.30,
        underlayOpacityLight: 0.14,
        speed: 0.58,
        noiseScale: 0.00018,
        noiseStrength: 0.005,
        damping: 0.9918,
        ambientCycle: 78,
        cursorStrength: 34,
        cursorInteraction: true,
        autoSwitch: false,
        imageDurationSeconds: 45,
        morphDurationSeconds: 2.8,
        introDurationSeconds: 1.8,
        introSpread: 0.85,
        dprCap: 1.5,
        darkBackground: '#050608',
        lightBackground: '#f4f4f6',
        showSwitcher: false,
      },
      images: [{
        src: destImage,
        title: opts.name || 'Custom',
        positionX: 50,
        positionY: 45,
        zoom: 1.12,
        focusX: 50,
        mobileZoom: 1.02,
      }],
    };
    writeFileSync(join(destDir, 'theme.json'), `${JSON.stringify(customTheme, null, 2)}\n`, 'utf8');
  }

  if (!themeId) {
    fail(opts, 'Provide --id <theme-id> or --image <path>. Run "node cli.mjs list" to see presets.');
  }

  const themeDir = join(paths.themesDir, themeId);
  if (!existsSync(join(themeDir, 'theme.json'))) {
    fail(opts, `Theme not found: ${themeId}`);
  }

  publishThemeDir(themeDir, paths);
  const state = readState(paths);
  if (state) {
    writeState({ ...state, themeId }, paths);
  }

  const port = state?.port || DEFAULT_PORT;
  let hotApplied = false;
  if (await isCdpAlive(port)) {
    await sleep(400);
    const res = runInjectorSync('once', port, paths);
    hotApplied = res.ok;
  }

  out(opts, {
    ok: true,
    themeId,
    hotApplied,
    note: hotApplied ? 'Applied immediately to WorkBuddy' : 'Published; run "node cli.mjs start" to launch WorkBuddy with skin',
  }, [
    `[workbuddy-marbledust] Theme switched to: ${themeId}`,
    hotApplied
      ? '  Live-updated in running WorkBuddy window.'
      : '  WorkBuddy CDP is not active yet. Run "node cli.mjs start" to apply.',
  ]);
}

async function cmdList(opts) {
  const paths = ensureStateDirs(getStatePaths());
  const themes = listAvailableThemes(paths);
  let activeId = null;
  const liveJson = join(paths.liveThemeDir, 'theme.json');
  if (existsSync(liveJson)) {
    try { activeId = JSON.parse(readFileSync(liveJson, 'utf8')).id; } catch {}
  }

  const lines = ['== WorkBuddy MarbleDust Themes =='];
  for (const t of themes) {
    const mark = t.id === activeId ? '*' : ' ';
    lines.push(`${mark} ${t.id.padEnd(24)} (${t.imageCount} img)  ${t.name}`);
  }
  out(opts, { ok: true, activeThemeId: activeId, themes }, lines);
}

async function cmdStatus(opts) {
  const paths = ensureStateDirs(getStatePaths());
  const state = readState(paths);
  const app = findWorkBuddyApp();
  const port = state?.port || DEFAULT_PORT;
  const cdpAlive = await isCdpAlive(port);
  const injectorActive = isInjectorRunning(paths);
  const wbRunning = app ? isWorkBuddyRunning(app) : false;

  let activeTheme = null;
  const liveJson = join(paths.liveThemeDir, 'theme.json');
  if (existsSync(liveJson)) {
    try { activeTheme = JSON.parse(readFileSync(liveJson, 'utf8')).id; } catch {}
  }

  out(opts, {
    ok: true,
    platform: process.platform,
    status: cdpAlive && injectorActive ? 'active' : 'inactive',
    workBuddyRunning: wbRunning,
    cdpPort: port,
    cdpAlive,
    injectorRunning: injectorActive,
    activeTheme,
    state,
    logFile: paths.injectorLog,
  }, [
    '== WorkBuddy MarbleDust Status ==',
    `Status:     ${cdpAlive && injectorActive ? 'ACTIVE' : 'INACTIVE'}`,
    `Theme:      ${activeTheme || 'none'}`,
    `WorkBuddy:  ${wbRunning ? 'Running' : 'Not running'}`,
    `CDP (${port}): ${cdpAlive ? 'Alive' : 'Not listening'}`,
    `Injector:   ${injectorActive ? 'Running' : 'Stopped'}`,
    `Log:        ${paths.injectorLog}`,
  ]);
}

async function cmdVerify(opts) {
  const paths = ensureStateDirs(getStatePaths());
  const state = readState(paths);
  const port = opts.port || state?.port || DEFAULT_PORT;
  const res = runInjectorSync('verify', port, paths);
  if (!res.ok) {
    fail(opts, 'Verification failed', { stdout: res.stdout, stderr: res.stderr });
  }
  out(opts, { ok: true, output: res.stdout }, [res.stdout || '[workbuddy-marbledust] Verification OK']);
}

async function cmdRestore(opts) {
  const paths = ensureStateDirs(getStatePaths());

  if (opts.detached && !opts.internalWorker) {
    spawnDetachedSelf('restore', opts, paths);
    return;
  }
  if (opts.internalWorker && opts.delayMs > 0) {
    await sleep(opts.delayMs);
  }

  const app = findWorkBuddyApp();
  const state = readState(paths);
  const port = opts.port || state?.port || DEFAULT_PORT;

  if (await isCdpAlive(port)) {
    runInjectorSync('remove', port, paths);
  }

  await stopInjector(paths);

  if (app) {
    if (isWorkBuddyRunning(app)) {
      await quitWorkBuddy(app);
    }
    if (!opts.noRestart) {
      launchWorkBuddy(app, { port: null });
    }
  }

  rmSync(paths.stateFile, { force: true });

  out(opts, {
    ok: true,
    restored: true,
    restartedNormalMode: Boolean(app && !opts.noRestart),
    themesPreservedAt: paths.themesDir,
  }, [
    '[workbuddy-marbledust] Restored official WorkBuddy appearance.',
    app && !opts.noRestart
      ? '  WorkBuddy relaunched in normal mode (CDP disabled).'
      : '  Injector stopped and state cleared.',
    `  Theme library preserved at: ${paths.themesDir}`,
  ]);
}

async function cmdInstallLauncher(opts) {
  const app = findWorkBuddyApp();
  if (IS_MAC) {
    const appsDir = join(homedir(), 'Applications');
    const bundleDir = join(appsDir, 'WorkBuddy MarbleDust.app');
    const macosDir = join(bundleDir, 'Contents', 'MacOS');
    const resDir = join(bundleDir, 'Contents', 'Resources');
    mkdirSync(macosDir, { recursive: true });
    mkdirSync(resDir, { recursive: true });

    // Reuse official WorkBuddy icon if available so Dock looks native
    let iconName = '';
    if (app) {
      const wbRes = join(app.appPath, 'Contents', 'Resources');
      if (existsSync(wbRes)) {
        const icns = readdirSync(wbRes).find((f) => f.endsWith('.icns'));
        if (icns) {
          copyFileSync(join(wbRes, icns), join(resDir, 'AppIcon.icns'));
          iconName = 'AppIcon';
        }
      }
    }

    const plist = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleName</key><string>WorkBuddy MarbleDust</string>
  <key>CFBundleDisplayName</key><string>WorkBuddy MarbleDust</string>
  <key>CFBundleIdentifier</key><string>io.github.workbuddy-marbledust.launcher</string>
  <key>CFBundleVersion</key><string>1.0.0</string>
  <key>CFBundleExecutable</key><string>launcher</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>LSUIElement</key><true/>${iconName ? `\n  <key>CFBundleIconFile</key><string>${iconName}</string>` : ''}
</dict>
</plist>
`;
    writeFileSync(join(bundleDir, 'Contents', 'Info.plist'), plist, 'utf8');

    const startScript = join(ROOT_DIR, 'scripts', 'mac', 'start.sh');
    const launcherBin = join(macosDir, 'launcher');
    const scriptBody = `#!/bin/bash
export PATH="/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin:$PATH"
exec "${startScript.replace(/"/g, '\\"')}" >/dev/null 2>&1
`;
    writeFileSync(launcherBin, scriptBody, 'utf8');
    chmodSync(launcherBin, 0o755);

    out(opts, { ok: true, platform: 'darwin', launcherPath: bundleDir }, [
      `[workbuddy-marbledust] Created macOS launcher: ${bundleDir}`,
      '  Pin "WorkBuddy MarbleDust" to your Dock or launch it from Spotlight to always open WorkBuddy with MarbleDust active.',
    ]);
    return;
  }

  if (IS_WIN) {
    let desktop = join(homedir(), 'Desktop');
    try {
      const resolvedDesktop = execFileSync('powershell.exe', [
        '-NoProfile',
        '-Command',
        "[Environment]::GetFolderPath('Desktop')",
      ], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true }).trim();
      if (resolvedDesktop) desktop = resolvedDesktop;
    } catch {}
    const lnkPath = join(desktop, 'WorkBuddy MarbleDust.lnk');
    const psScript = join(ROOT_DIR, 'scripts', 'win', 'start.ps1');
    const iconLoc = app ? `${app.exePath},0` : '';
    const esc = (s) => s.replace(/'/g, "''");
    const psArgs = `-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File "${psScript}"`;
    const cmd = [
      `$w = New-Object -ComObject WScript.Shell;`,
      `$s = $w.CreateShortcut('${esc(lnkPath)}');`,
      `$s.TargetPath = 'powershell.exe';`,
      `$s.Arguments = '${esc(psArgs)}';`,
      `$s.WorkingDirectory = '${esc(ROOT_DIR)}';`,
      iconLoc ? `$s.IconLocation = '${esc(iconLoc)}';` : '',
      `$s.Save();`,
    ].join(' ');
    execFileSync('powershell.exe', ['-NoProfile', '-Command', cmd], { stdio: 'ignore', windowsHide: true });

    out(opts, { ok: true, platform: 'win32', launcherPath: lnkPath }, [
      `[workbuddy-marbledust] Created Windows Desktop shortcut: ${lnkPath}`,
      '  Double-click "WorkBuddy MarbleDust" on your Desktop (or pin it to Taskbar) to always launch WorkBuddy with MarbleDust.',
    ]);
    return;
  }

  fail(opts, `install-launcher is only supported on macOS and Windows (current: ${process.platform})`);
}

async function cmdRemoveLauncher(opts) {
  let target;
  if (IS_MAC) {
    target = join(homedir(), 'Applications', 'WorkBuddy MarbleDust.app');
  } else {
    let desktop = join(homedir(), 'Desktop');
    try {
      const resolvedDesktop = execFileSync('powershell.exe', [
        '-NoProfile',
        '-Command',
        "[Environment]::GetFolderPath('Desktop')",
      ], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true }).trim();
      if (resolvedDesktop) desktop = resolvedDesktop;
    } catch {}
    target = join(desktop, 'WorkBuddy MarbleDust.lnk');
  }
  rmSync(target, { recursive: true, force: true });
  out(opts, { ok: true, removed: target }, [
    `[workbuddy-marbledust] Removed launcher: ${target}`,
  ]);
}

function cmdHelp() {
  console.log(`WorkBuddy MarbleDust (macOS & Windows)

Usage:
  node cli.mjs start            [--id <theme>] [--port 9342] [--no-restart] [--detached] [--skip-verify] [--json]
  node cli.mjs switch           --id <theme-id> [--json]
  node cli.mjs switch           --image <path> [--name <title>] [--json]
  node cli.mjs list             [--json]
  node cli.mjs status           [--json]
  node cli.mjs verify           [--json]
  node cli.mjs restore          [--detached] [--no-restart] [--json]
  node cli.mjs install-launcher [--json]   Create Dock/Spotlight (.app) or Desktop (.lnk) persistent launcher
  node cli.mjs remove-launcher  [--json]   Remove persistent launcher
  node cli.mjs doctor           [--json]

Environment variables:
  WBMD_APP_PATH    Override WorkBuddy.app (macOS) or WorkBuddy.exe (Windows)
  WBMD_STATE_DIR   Override runtime state directory
`);
}

async function main() {
  const { cmd, opts } = parseCli(process.argv);
  if (cmd === 'start') return cmdStart(opts);
  if (cmd === 'switch') return cmdSwitch(opts);
  if (cmd === 'list') return cmdList(opts);
  if (cmd === 'status') return cmdStatus(opts);
  if (cmd === 'verify') return cmdVerify(opts);
  if (cmd === 'restore') return cmdRestore(opts);
  if (cmd === 'install-launcher') return cmdInstallLauncher(opts);
  if (cmd === 'remove-launcher') return cmdRemoveLauncher(opts);
  if (cmd === 'doctor') return cmdDoctor(opts);
  cmdHelp();
}

main().catch((err) => {
  console.error(`[workbuddy-marbledust][fatal] ${err.stack || err.message}`);
  process.exit(1);
});
