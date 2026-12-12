// WorkBuddy MarbleDust: Cross-Platform OS Helpers (macOS & Windows)
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdirSync, openSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, join, resolve } from 'node:path';

export const IS_MAC = process.platform === 'darwin';
export const IS_WIN = process.platform === 'win32';
export const DEFAULT_PORT = 9342;
export const MAC_BUNDLE_IDS = ['com.tencent.workbuddy.mac', 'com.workbuddy.workbuddy'];
export const MAC_TEAM_ID = 'FN2V63AD2J';

export function getStatePaths() {
  let root;
  if (process.env.WBMD_STATE_DIR || process.env.WBPS_STATE_DIR) {
    root = resolve(process.env.WBMD_STATE_DIR || process.env.WBPS_STATE_DIR);
  } else if (IS_MAC) {
    root = join(homedir(), 'Library', 'Application Support', 'WorkBuddyMarbleDust');
  } else if (IS_WIN) {
    const localAppData = process.env.LOCALAPPDATA || join(homedir(), 'AppData', 'Local');
    root = join(localAppData, 'WorkBuddyMarbleDust');
  } else {
    root = join(homedir(), '.config', 'workbuddy-marbledust');
  }

  return {
    root,
    stateFile: join(root, 'state.json'),
    liveThemeDir: join(root, 'theme'),
    themesDir: join(root, 'themes'),
    logDir: join(root, 'logs'),
    injectorPidFile: join(root, 'injector.pid'),
    injectorLog: join(root, 'logs', 'injector.log'),
    detachedLog: join(root, 'logs', 'detached.log'),
  };
}

export function ensureStateDirs(paths = getStatePaths()) {
  for (const dir of [paths.root, paths.liveThemeDir, paths.themesDir, paths.logDir]) {
    mkdirSync(dir, { recursive: true });
  }
  return paths;
}

export function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function tryExec(bin, args, opts = {}) {
  try {
    return execFileSync(bin, args, {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
      ...opts,
    }).trim();
  } catch {
    return null;
  }
}

// ---------- WorkBuddy Application Discovery ----------
export function findWorkBuddyApp() {
  if (IS_MAC) {
    const candidates = [
      process.env.WBMD_APP_PATH || process.env.WBPS_APP_PATH,
      '/Applications/WorkBuddy.app',
      join(homedir(), 'Applications', 'WorkBuddy.app'),
    ].filter(Boolean);

    for (const appBundle of candidates) {
      if (!existsSync(appBundle)) continue;
      const plist = join(appBundle, 'Contents', 'Info.plist');
      const bundleId = tryExec('/usr/libexec/PlistBuddy', ['-c', 'Print CFBundleIdentifier', plist]);
      const version = tryExec('/usr/libexec/PlistBuddy', ['-c', 'Print CFBundleShortVersionString', plist]) || 'unknown';
      const execName = tryExec('/usr/libexec/PlistBuddy', ['-c', 'Print CFBundleExecutable', plist]) || 'Electron';
      const exePath = join(appBundle, 'Contents', 'MacOS', execName);
      if (!existsSync(exePath)) continue;

      const knownBundle = bundleId && MAC_BUNDLE_IDS.includes(bundleId);
      const nameMatch = basename(appBundle).toLowerCase() === 'workbuddy.app';
      if (knownBundle || nameMatch) {
        return {
          platform: 'darwin',
          appPath: appBundle,
          exePath,
          bundleId: bundleId || MAC_BUNDLE_IDS[0],
          version,
        };
      }
    }
    return null;
  }

  if (IS_WIN) {
    const localAppData = process.env.LOCALAPPDATA || join(homedir(), 'AppData', 'Local');
    const progFiles = process.env.ProgramFiles || 'C:\\Program Files';
    const progFiles86 = process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)';

    const candidates = [
      process.env.WBMD_APP_PATH || process.env.WBPS_APP_PATH,
      join(localAppData, 'Programs', 'WorkBuddy', 'WorkBuddy.exe'),
      join(localAppData, 'WorkBuddy', 'WorkBuddy.exe'),
      join(localAppData, 'Tencent', 'WorkBuddy', 'WorkBuddy.exe'),
      join(progFiles, 'WorkBuddy', 'WorkBuddy.exe'),
      join(progFiles, 'Tencent', 'WorkBuddy', 'WorkBuddy.exe'),
      join(progFiles86, 'WorkBuddy', 'WorkBuddy.exe'),
      join(progFiles86, 'Tencent', 'WorkBuddy', 'WorkBuddy.exe'),
    ].filter(Boolean);

    for (const exePath of candidates) {
      if (existsSync(exePath)) {
        return {
          platform: 'win32',
          appPath: exePath,
          exePath,
          processName: basename(exePath),
          version: getWindowsFileVersion(exePath),
        };
      }
    }

    // Fallback: inspect Windows Registry uninstall entries (DisplayIcon & InstallLocation)
    const regKeys = [
      'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall',
      'HKLM\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall',
      'HKLM\\Software\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall',
    ];
    for (const key of regKeys) {
      const out = tryExec('reg', ['query', key, '/s', '/f', 'WorkBuddy', '/d']);
      if (!out) continue;
      const exeMatch = out.match(/([A-Za-z]:\\[^\r\n",]*?WorkBuddy\.exe)/i);
      if (exeMatch && existsSync(exeMatch[1])) {
        return {
          platform: 'win32',
          appPath: exeMatch[1],
          exePath: exeMatch[1],
          processName: basename(exeMatch[1]),
          version: getWindowsFileVersion(exeMatch[1]),
        };
      }
      const dirMatch = out.match(/InstallLocation\s+REG_\w+\s+([A-Za-z]:\\[^\r\n"]+)/i);
      if (dirMatch) {
        const fromDir = join(dirMatch[1].trim(), 'WorkBuddy.exe');
        if (existsSync(fromDir)) {
          return {
            platform: 'win32',
            appPath: fromDir,
            exePath: fromDir,
            processName: basename(fromDir),
            version: getWindowsFileVersion(fromDir),
          };
        }
      }
    }
    return null;
  }

  return null;
}

function getWindowsFileVersion(exePath) {
  const escaped = exePath.replace(/'/g, "''");
  const ver = tryExec('powershell.exe', [
    '-NoProfile',
    '-Command',
    `(Get-Item -LiteralPath '${escaped}').VersionInfo.ProductVersion`,
  ]);
  return ver || 'unknown';
}

// ---------- Signature Verification ----------
export function verifyWorkBuddySignature(appInfo, { skipVerify = false } = {}) {
  if (skipVerify) {
    return { ok: true, skipped: true, detail: 'Signature check skipped by user flag' };
  }

  if (IS_MAC) {
    try {
      execFileSync('codesign', ['--verify', '--strict', appInfo.appPath], { stdio: 'ignore' });
    } catch {
      return { ok: false, detail: `macOS codesign verification failed for ${appInfo.appPath}` };
    }
    let infoOut = '';
    try {
      execFileSync('codesign', ['-dv', appInfo.appPath], { stdio: ['ignore', 'pipe', 'pipe'] });
    } catch (e) {
      infoOut = `${e.stdout || ''}\n${e.stderr || ''}`;
    }
    if (!infoOut) {
      const res = tryExec('sh', ['-c', `codesign -dv "${appInfo.appPath}" 2>&1`]) || '';
      infoOut = res;
    }
    const teamMatch = infoOut.match(/^TeamIdentifier=(.+)$/m);
    const teamId = teamMatch ? teamMatch[1].trim() : '';
    if (teamId !== MAC_TEAM_ID) {
      return {
        ok: false,
        detail: `Team ID mismatch (expected ${MAC_TEAM_ID}, got ${teamId || 'none'})`,
      };
    }
    return { ok: true, teamId, detail: `Signed by Tencent (${teamId})` };
  }

  if (IS_WIN) {
    const escaped = appInfo.exePath.replace(/'/g, "''");
    const out = tryExec('powershell.exe', [
      '-NoProfile',
      '-Command',
      `$s = Get-AuthenticodeSignature -LiteralPath '${escaped}'; Write-Output ($s.Status.ToString() + '|' + $s.SignerCertificate.Subject)`,
    ]);
    if (!out) {
      return { ok: true, warning: true, detail: 'Unable to query Authenticode signature; proceeding' };
    }
    const [status, subject = ''] = out.split('|');
    if (status === 'Valid') {
      return { ok: true, detail: `Authenticode Valid (${subject.slice(0, 80)})` };
    }
    return {
      ok: true,
      warning: true,
      detail: `Authenticode status: ${status} (use --skip-verify to silence)`,
    };
  }

  return { ok: true, skipped: true, detail: 'Unsupported platform for signature check' };
}

// ---------- WorkBuddy Process Management ----------
export function isWorkBuddyRunning(appInfo) {
  if (IS_MAC) {
    const out = tryExec('pgrep', ['-f', appInfo.exePath]);
    return Boolean(out);
  }
  if (IS_WIN) {
    const out = tryExec('tasklist', ['/FI', `IMAGENAME eq ${appInfo.processName}`, '/NH']);
    return Boolean(out && out.toLowerCase().includes(appInfo.processName.toLowerCase()));
  }
  return false;
}

export async function quitWorkBuddy(appInfo) {
  if (!isWorkBuddyRunning(appInfo)) return;

  if (IS_MAC) {
    tryExec('osascript', ['-e', `tell application id "${appInfo.bundleId}" to quit`]);
    for (let i = 0; i < 15; i++) {
      if (!isWorkBuddyRunning(appInfo)) return;
      await sleep(1000);
    }
    tryExec('pkill', ['-f', appInfo.exePath]);
    await sleep(1000);
    return;
  }

  if (IS_WIN) {
    const procName = appInfo.processName.replace(/\.exe$/i, '');
    tryExec('powershell.exe', [
      '-NoProfile',
      '-Command',
      `Get-Process -Name '${procName}' -ErrorAction SilentlyContinue | ForEach-Object { $_.CloseMainWindow() | Out-Null }`,
    ]);
    for (let i = 0; i < 12; i++) {
      if (!isWorkBuddyRunning(appInfo)) return;
      await sleep(1000);
    }
    tryExec('taskkill', ['/IM', appInfo.processName, '/F']);
    await sleep(1200);
  }
}

export function launchWorkBuddy(appInfo, { port = null } = {}) {
  const cdpArgs = port
    ? [`--remote-debugging-address=127.0.0.1`, `--remote-debugging-port=${port}`]
    : [];

  if (IS_MAC) {
    const openArgs = port ? ['-na', appInfo.appPath, '--args', ...cdpArgs] : ['-a', appInfo.appPath];
    const child = spawn('open', openArgs, { detached: true, stdio: 'ignore' });
    child.unref();
    return;
  }

  if (IS_WIN) {
    const child = spawn(appInfo.exePath, cdpArgs, {
      detached: true,
      stdio: 'ignore',
      windowsHide: false,
    });
    child.unref();
  }
}

// ---------- CDP Reachability & Port Ownership ----------
export async function isCdpAlive(port) {
  try {
    const res = await fetch(`http://127.0.0.1:${port}/json/version`, {
      signal: AbortSignal.timeout(2000),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export function verifyPortOwner(port, appInfo) {
  if (IS_MAC) {
    const pidsRaw = tryExec('lsof', ['-nP', '-ti', `TCP:${port}`, '-sTCP:LISTEN']);
    if (!pidsRaw) return false;
    const pids = pidsRaw.split(/\s+/).filter(Boolean);
    let ok = false;
    for (const pid of pids) {
      const comm = tryExec('ps', ['-p', pid, '-o', 'comm=']) || '';
      if (comm === appInfo.exePath || comm.startsWith(`${appInfo.exePath} Helper`) || comm.includes('WorkBuddy')) {
        ok = true;
      } else {
        return false;
      }
    }
    return ok;
  }

  if (IS_WIN) {
    const expectedProc = (appInfo?.processName || 'WorkBuddy.exe').replace(/\.exe$/i, '').toLowerCase();
    const matchesOwner = (name) => {
      const lower = (name || '').toLowerCase();
      return lower.includes('workbuddy') || (expectedProc && lower.includes(expectedProc));
    };
    const out = tryExec('powershell.exe', [
      '-NoProfile',
      '-Command',
      `$c = Get-NetTCPConnection -LocalPort ${port} -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1; if ($c) { (Get-Process -Id $c.OwningProcess -ErrorAction SilentlyContinue).ProcessName }`,
    ]);
    if (out) {
      return matchesOwner(out);
    }
    // Fallback netstat
    const ns = tryExec('netstat', ['-ano', '-p', 'TCP']) || '';
    const line = ns.split(/\r?\n/).find((l) => l.includes(`127.0.0.1:${port}`) && l.includes('LISTENING'));
    if (!line) return false;
    const pid = line.trim().split(/\s+/).pop();
    const tl = tryExec('tasklist', ['/FI', `PID eq ${pid}`, '/NH']) || '';
    return matchesOwner(tl);
  }

  return true;
}

export async function waitForCdp(port, appInfo, timeoutSec = 45) {
  for (let i = 0; i < timeoutSec; i++) {
    if (await isCdpAlive(port) && verifyPortOwner(port, appInfo)) {
      return true;
    }
    await sleep(1000);
  }
  return false;
}

// ---------- Injector Daemon Process Management ----------
export function isPidAlive(pid) {
  if (!pid || !Number.isInteger(Number(pid))) return false;
  try {
    process.kill(Number(pid), 0);
    return true;
  } catch {
    return false;
  }
}

export function isInjectorRunning(paths = getStatePaths()) {
  if (!existsSync(paths.injectorPidFile)) return false;
  const pid = Number(readFileSync(paths.injectorPidFile, 'utf8').trim());
  if (!isPidAlive(pid)) return false;

  if (IS_MAC) {
    const args = tryExec('ps', ['-p', String(pid), '-o', 'args=']) || '';
    return args.includes('injector.mjs');
  }
  if (IS_WIN) {
    const cmd = tryExec('powershell.exe', [
      '-NoProfile',
      '-Command',
      `(Get-CimInstance Win32_Process -Filter "ProcessId=${pid}" -ErrorAction SilentlyContinue).CommandLine`,
    ]) || '';
    return cmd.includes('injector.mjs') || cmd === '';
  }
  return true;
}

export async function stopInjector(paths = getStatePaths()) {
  if (!existsSync(paths.injectorPidFile)) return;
  const pid = Number(readFileSync(paths.injectorPidFile, 'utf8').trim());
  if (pid && isInjectorRunning(paths)) {
    try {
      process.kill(pid, 'SIGTERM');
    } catch {}
    for (let i = 0; i < 5; i++) {
      if (!isPidAlive(pid)) break;
      await sleep(500);
    }
    if (isPidAlive(pid)) {
      try { process.kill(pid, 'SIGKILL'); } catch {}
    }
  }
  rmSync(paths.injectorPidFile, { force: true });
}

export function startInjectorDaemon({ injectorPath, port, themeDir, assetsDir, paths = getStatePaths() }) {
  ensureStateDirs(paths);
  writeFileSync(paths.injectorLog, '');
  const logFd = openSync(paths.injectorLog, 'a');
  const child = spawn(process.execPath, [
    injectorPath,
    '--watch',
    '--port', String(port),
    '--theme-dir', themeDir,
    '--assets-dir', assetsDir,
  ], {
    detached: true,
    stdio: ['ignore', logFd, logFd],
    windowsHide: true,
  });
  child.unref();
  writeFileSync(paths.injectorPidFile, `${child.pid}\n`, 'utf8');
  return child.pid;
}

export function readState(paths = getStatePaths()) {
  if (!existsSync(paths.stateFile)) return null;
  try {
    return JSON.parse(readFileSync(paths.stateFile, 'utf8'));
  } catch {
    return null;
  }
}

export function writeState(data, paths = getStatePaths()) {
  ensureStateDirs(paths);
  writeFileSync(paths.stateFile, `${JSON.stringify(data, null, 2)}\n`, 'utf8');
}
