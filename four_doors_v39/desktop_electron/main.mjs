/**
 * PROVADIA — Universal Desktop Electron Main Process (Windows x64 & macOS Universal arm64/x64)
 * Release: v39.0.0 · Direct Founder Order (File 193 + File 305 Part 11)
 *
 * Capabilities & Security Invariants:
 *   - Bundles the complete integrated v39 PROVADIA civilization locally (offline-first)
 *   - Golden PROVADIA Coin icon & splash screen (Logo Law)
 *   - contextIsolation: true, nodeIntegration: false, sandbox: true, webSecurity: true
 *   - Zero secrets, zero private keys, zero custody in app bundle
 *   - Embedded local HTTP server (127.0.0.1:0) with full Range streaming + MIME table
 *   - Live authorized server connections: https://api.provadiacoin.com & https://rpc.provadiacoin.com (Chain 777111)
 *   - Offline Mode toggle cuts all non-loopback network requests while local civilization & Solnik offline mind run cleanly
 *   - Real SHA-256 verified update checker & installer (HTTPS or loopback test manifest)
 */

import http from 'node:http';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { app, BrowserWindow, Menu, shell, ipcMain, dialog, session } from 'electron';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const API_LIVE_URL = process.env.PROVADIA_API_URL || 'https://api.provadiacoin.com';
const RPC_LIVE_URL = process.env.PROVADIA_RPC_URL || 'https://rpc.provadiacoin.com';
const DEFAULT_UPDATE_MANIFEST_URL = process.env.PROVADIA_UPDATE_URL || 'https://provadiacoin.com/provadia_four_doors_updates.json';

const ALLOWED_EXTERNAL_HOSTS = new Set([
  'provadiacoin.com',
  'www.provadiacoin.com',
  'rpc.provadiacoin.com',
  'api.provadiacoin.com',
  'pump.fun',
  'solscan.io',
  'magiceden.us',
  'gateway.irys.xyz',
  't.me',
  'drive.google.com',
]);

const MIME = Object.freeze({
  '.html': 'text/html; charset=utf-8',
  '.htm': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.cjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
  '.ktx2': 'image/ktx2',
  '.usdz': 'model/vnd.usdz+zip',
  '.wasm': 'application/wasm',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ttf': 'font/ttf',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.csv': 'text/csv; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
});

let mainWindow = null;
let splashWindow = null;
let localServer = null;
let localBaseUrl = null;
let offlineMode = false;
let webRequestHookInstalled = false;
let lastVerifiedUpdate = null;

function resolveSiteDir() {
  if (app.isPackaged) {
    const packed = path.join(process.resourcesPath, 'site_v39');
    if (fs.existsSync(packed)) return packed;
  }
  return path.resolve(__dirname, '..', 'source_v39', 'site_v39');
}

function resolveBrandSuiteDir() {
  if (app.isPackaged) {
    const packed = path.join(process.resourcesPath, 'brand_logo_suite');
    if (fs.existsSync(packed)) return packed;
  }
  return path.resolve(__dirname, '..', 'brand_logo_suite');
}

function resolveWindowIcon() {
  const suite = resolveBrandSuiteDir();
  if (process.platform === 'win32') {
    const ico = path.join(suite, 'windows', 'provadia-coin.ico');
    if (fs.existsSync(ico)) return ico;
  }
  const png = path.join(suite, 'provadia_coin_logo_1024.png');
  return fs.existsSync(png) ? png : undefined;
}

function isAllowedExternalUrl(rawUrl) {
  try {
    const u = new URL(rawUrl);
    if (u.protocol !== 'https:') return false;
    return ALLOWED_EXTERNAL_HOSTS.has(u.hostname.toLowerCase());
  } catch {
    return false;
  }
}

function isAllowedUpdateUrl(rawUrl) {
  try {
    const u = new URL(rawUrl);
    if (u.protocol === 'https:') return true;
    if (u.protocol === 'http:' && (u.hostname === '127.0.0.1' || u.hostname === 'localhost')) return true;
    return false;
  } catch {
    return false;
  }
}

function isLoopbackUrl(rawUrl) {
  try {
    const u = new URL(rawUrl);
    if (u.protocol === 'file:' || u.protocol === 'data:' || u.protocol === 'blob:' || u.protocol === 'devtools:') return true;
    return u.hostname === '127.0.0.1' || u.hostname === 'localhost';
  } catch {
    return false;
  }
}

function parseSemver(v) {
  const clean = String(v || '0.0.0').trim().replace(/^v/i, '').split('-')[0];
  const parts = clean.split('.').map((n) => Number.parseInt(n, 10) || 0);
  return [parts[0] || 0, parts[1] || 0, parts[2] || 0];
}

function compareSemver(a, b) {
  const pa = parseSemver(a);
  const pb = parseSemver(b);
  for (let i = 0; i < 3; i++) {
    if (pa[i] !== pb[i]) return pa[i] > pb[i] ? 1 : -1;
  }
  return 0;
}

function buildDesktopSiteConfigJs() {
  const cfg = {
    bundleId: `PROVADIA_FOUR_DOORS_v${app.getVersion().replace(/\./g, '_')}`,
    appVersion: app.getVersion(),
    builtAtUtc: new Date().toISOString(),
    defaultApiBase: offlineMode ? null : API_LIVE_URL,
    rpcUrl: RPC_LIVE_URL,
    platform: `electron-${process.platform}-${process.arch}`,
    offlineMode,
  };
  return `window.__PROVADIA_SITE_CONFIG__ = ${JSON.stringify(cfg, null, 2)};\n`;
}

function startEmbeddedStaticServer(siteDir, brandDir) {
  const server = http.createServer((req, res) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Method Not Allowed');
      return;
    }

    const reqUrl = new URL(req.url || '/', 'http://127.0.0.1');
    const rawPath = reqUrl.pathname === '/' ? '/index.html' : reqUrl.pathname;

    // Serve desktop-tuned site config so every page automatically knows authorized live endpoints + offline mode
    if (rawPath === '/provadia_site_config.js') {
      const js = buildDesktopSiteConfigJs();
      const buf = Buffer.from(js, 'utf8');
      res.writeHead(200, {
        'Content-Type': 'text/javascript; charset=utf-8',
        'Content-Length': buf.length,
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      });
      if (req.method === 'HEAD') res.end(); else res.end(buf);
      return;
    }

    // Serve golden PROVADIA coin icon for splash & favicon
    if (rawPath === '/favicon.ico') {
      const ico = path.join(brandDir, 'windows', 'provadia-coin.ico');
      if (fs.existsSync(ico)) {
        const st = fs.statSync(ico);
        res.writeHead(200, { 'Content-Type': 'image/x-icon', 'Content-Length': st.size });
        if (req.method === 'HEAD') { res.end(); return; }
        fs.createReadStream(ico).pipe(res);
        return;
      }
    }
    if (rawPath === '/__provadia_splash.html') {
      const sp = path.join(__dirname, 'splash.html');
      const html = fs.readFileSync(sp, 'utf8').replace('v39.0.0', `v${app.getVersion()}`);
      const buf = Buffer.from(html, 'utf8');
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Content-Length': buf.length });
      res.end(buf);
      return;
    }
    if (rawPath === '/splash-coin.png') {
      const png = path.join(brandDir, 'provadia_coin_logo_1024.png');
      if (fs.existsSync(png)) {
        const st = fs.statSync(png);
        res.writeHead(200, { 'Content-Type': 'image/png', 'Content-Length': st.size });
        fs.createReadStream(png).pipe(res);
        return;
      }
    }

    let decoded;
    try { decoded = decodeURIComponent(rawPath); } catch { res.writeHead(400); res.end('Bad Request'); return; }
    if (decoded.includes('\0')) { res.writeHead(400); res.end('Bad Request'); return; }

    const base = path.resolve(siteDir);
    let target = path.resolve(base, decoded.replace(/^\/+/, ''));
    if (target !== base && !target.startsWith(base + path.sep)) {
      res.writeHead(403);
      res.end('Forbidden');
      return;
    }

    try {
      if (fs.existsSync(target) && fs.statSync(target).isDirectory()) {
        target = path.join(target, 'index.html');
      } else if (!fs.existsSync(target) && !path.extname(target) && fs.existsSync(`${target}.html`)) {
        target = `${target}.html`;
      }
      const st = fs.statSync(target);
      if (!st.isFile()) throw new Error('NOT_FILE');

      const ext = path.extname(target).toLowerCase();
      const contentType = MIME[ext] || 'application/octet-stream';
      const headers = {
        'Content-Type': contentType,
        'Accept-Ranges': 'bytes',
        'Cache-Control': 'no-cache',
        'X-Content-Type-Options': 'nosniff',
      };

      // Support HTTP Range requests for seamless video/audio playback inside Desktop app
      const rangeHeader = req.headers.range;
      if (rangeHeader && /^bytes=\d*-\d*$/.test(rangeHeader)) {
        const [startStr, endStr] = rangeHeader.replace(/^bytes=/, '').split('-');
        let start = startStr ? Number.parseInt(startStr, 10) : 0;
        let end = endStr ? Number.parseInt(endStr, 10) : st.size - 1;
        if (Number.isNaN(start) || start < 0) start = 0;
        if (Number.isNaN(end) || end >= st.size) end = st.size - 1;
        if (start > end || start >= st.size) {
          res.writeHead(416, { 'Content-Range': `bytes */${st.size}` });
          res.end();
          return;
        }
        headers['Content-Range'] = `bytes ${start}-${end}/${st.size}`;
        headers['Content-Length'] = end - start + 1;
        res.writeHead(206, headers);
        if (req.method === 'HEAD') { res.end(); return; }
        fs.createReadStream(target, { start, end }).pipe(res);
        return;
      }

      headers['Content-Length'] = st.size;
      res.writeHead(200, headers);
      if (req.method === 'HEAD') { res.end(); return; }
      fs.createReadStream(target).pipe(res);
    } catch {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('404 Not Found');
    }
  });

  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      server.off('error', reject);
      const { port } = server.address();
      resolve({ server, port, url: `http://127.0.0.1:${port}` });
    });
  });
}

function installOfflineInterceptor() {
  if (webRequestHookInstalled) return;
  webRequestHookInstalled = true;
  session.defaultSession.webRequest.onBeforeRequest((details, callback) => {
    if (offlineMode && !isLoopbackUrl(details.url)) {
      callback({ cancel: true });
      return;
    }
    callback({});
  });
}

async function applyOfflineMode(enabled) {
  offlineMode = Boolean(enabled);
  installOfflineInterceptor();
  buildAppMenu();
  if (mainWindow && !mainWindow.isDestroyed()) {
    try {
      await mainWindow.webContents.executeJavaScript(
        `window.dispatchEvent(new Event(${JSON.stringify(offlineMode ? 'offline' : 'online')}));`
      );
    } catch { /* ignore if page still navigating */ }
  }
  return { ok: true, offlineMode };
}

function buildRouteUrl(routePath) {
  if (!localBaseUrl) return null;
  const clean = String(routePath || '/').startsWith('/') ? String(routePath || '/') : `/${routePath}`;
  const sep = clean.includes('?') ? '&' : '?';
  const apiParam = offlineMode ? 'api=static' : `api=${encodeURIComponent(API_LIVE_URL)}`;
  return `${localBaseUrl}${clean}${sep}platform=electron-${process.platform}&v=${encodeURIComponent(app.getVersion())}&${apiParam}&rpc=${encodeURIComponent(RPC_LIVE_URL)}`;
}

async function checkForUpdates(manifestUrlOverride = null) {
  const url = manifestUrlOverride || DEFAULT_UPDATE_MANIFEST_URL;
  if (!isAllowedUpdateUrl(url)) {
    return { ok: false, error: 'UPDATE_URL_NOT_ALLOWED', url };
  }
  const currentVersion = app.getVersion();
  const platformKey = process.platform === 'win32' ? 'win32-x64' : process.platform === 'darwin' ? 'darwin-universal' : `${process.platform}-${process.arch}`;
  try {
    const res = await fetch(url, { headers: { 'User-Agent': `PROVADIA-Desktop/${currentVersion}` }, cache: 'no-store' });
    if (!res.ok) {
      return { ok: false, error: `HTTP_${res.status}`, currentVersion, manifestUrl: url };
    }
    const manifest = await res.json();
    const latestVersion = String(manifest.latestVersion || manifest.version || currentVersion);
    const platformPkg = (manifest.platforms && manifest.platforms[platformKey]) || null;
    const updateAvailable = compareSemver(latestVersion, currentVersion) > 0;
    return {
      ok: true,
      currentVersion,
      latestVersion,
      updateAvailable,
      platformKey,
      manifestUrl: url,
      releaseNotes: manifest.releaseNotes || '',
      packageInfo: platformPkg,
    };
  } catch (err) {
    return {
      ok: false,
      error: err && err.message ? err.message : 'UPDATE_CHECK_FAILED',
      currentVersion,
      manifestUrl: url,
      offlineMode,
    };
  }
}

async function downloadAndVerifyUpdate(manifestUrlOverride = null) {
  const check = await checkForUpdates(manifestUrlOverride);
  if (!check.ok) return check;
  if (!check.updateAvailable) {
    return { ok: true, status: 'UP_TO_DATE', currentVersion: check.currentVersion, latestVersion: check.latestVersion };
  }
  const pkg = check.packageInfo;
  if (!pkg || !pkg.url || !pkg.sha256) {
    return { ok: false, error: 'MISSING_PLATFORM_PACKAGE_OR_SHA256', check };
  }
  if (!isAllowedUpdateUrl(pkg.url)) {
    return { ok: false, error: 'PACKAGE_URL_NOT_ALLOWED', url: pkg.url };
  }

  const updateDir = path.join(app.getPath('temp'), 'provadia-updates');
  await fsp.mkdir(updateDir, { recursive: true });
  const safeName = path.basename(pkg.fileName || new URL(pkg.url).pathname || `provadia-update-${check.latestVersion}.bin`).replace(/[^a-zA-Z0-9._-]/g, '_');
  const destPath = path.join(updateDir, safeName);

  const res = await fetch(pkg.url, { headers: { 'User-Agent': `PROVADIA-Desktop/${app.getVersion()}` } });
  if (!res.ok) {
    return { ok: false, error: `DOWNLOAD_HTTP_${res.status}`, url: pkg.url };
  }
  const arrBuf = await res.arrayBuffer();
  const buf = Buffer.from(arrBuf);
  const actualSha256 = crypto.createHash('sha256').update(buf).digest('hex').toLowerCase();
  const expectedSha256 = String(pkg.sha256).trim().toLowerCase();

  if (actualSha256 !== expectedSha256) {
    return {
      ok: false,
      error: 'SHA256_MISMATCH',
      expectedSha256,
      actualSha256,
    };
  }

  await fsp.writeFile(destPath, buf);
  lastVerifiedUpdate = {
    version: check.latestVersion,
    filePath: destPath,
    sha256: actualSha256,
    bytes: buf.length,
    verifiedAtUtc: new Date().toISOString(),
  };

  return {
    ok: true,
    status: 'VERIFIED_READY_TO_INSTALL',
    currentVersion: check.currentVersion,
    latestVersion: check.latestVersion,
    filePath: destPath,
    sha256: actualSha256,
    bytes: buf.length,
  };
}

async function installVerifiedUpdate({ filePath, silent = false } = {}) {
  if (!lastVerifiedUpdate || !filePath || path.resolve(filePath) !== path.resolve(lastVerifiedUpdate.filePath)) {
    return { ok: false, error: 'UNVERIFIED_UPDATE_PATH_REJECTED' };
  }
  if (!fs.existsSync(lastVerifiedUpdate.filePath)) {
    return { ok: false, error: 'UPDATE_FILE_MISSING' };
  }
  // Re-verify SHA-256 right before execution
  const buf = await fsp.readFile(lastVerifiedUpdate.filePath);
  const recheckSha = crypto.createHash('sha256').update(buf).digest('hex').toLowerCase();
  if (recheckSha !== lastVerifiedUpdate.sha256) {
    return { ok: false, error: 'PRE_EXEC_SHA256_MISMATCH' };
  }

  if (process.platform === 'win32') {
    const args = silent ? ['/S'] : [];
    const child = spawn(lastVerifiedUpdate.filePath, args, {
      detached: true,
      stdio: 'ignore',
      windowsHide: Boolean(silent),
    });
    child.unref();
    setTimeout(() => app.quit(), 400);
    return { ok: true, launched: true, pid: child.pid, silent: Boolean(silent), version: lastVerifiedUpdate.version };
  }

  if (process.platform === 'darwin') {
    const openErr = await shell.openPath(lastVerifiedUpdate.filePath);
    if (openErr) return { ok: false, error: openErr };
    return { ok: true, launched: true, openedPath: lastVerifiedUpdate.filePath, version: lastVerifiedUpdate.version };
  }

  return { ok: false, error: 'UNSUPPORTED_PLATFORM_INSTALLER' };
}

function createSplashWindow() {
  if (process.argv.includes('--no-splash') || process.env.PROVADIA_NO_SPLASH === '1') return null;
  const win = new BrowserWindow({
    width: 440,
    height: 440,
    frame: false,
    resizable: false,
    center: true,
    alwaysOnTop: true,
    backgroundColor: '#06111c',
    icon: resolveWindowIcon(),
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  win.loadURL(`${localBaseUrl}/__provadia_splash.html`);
  return win;
}

function createMainWindow(startUrl) {
  const win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 960,
    minHeight: 620,
    title: `PROVADIA — Complete Civilization (v${app.getVersion()})`,
    backgroundColor: '#06111c',
    icon: resolveWindowIcon(),
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
      webgl: true,
    },
  });

  win.once('ready-to-show', () => {
    if (splashWindow && !splashWindow.isDestroyed()) {
      splashWindow.close();
      splashWindow = null;
    }
    win.show();
  });

  win.webContents.setWindowOpenHandler(({ url }) => {
    if (isAllowedExternalUrl(url)) {
      shell.openExternal(url);
      return { action: 'deny' };
    }
    if (localBaseUrl && url.startsWith(localBaseUrl)) {
      win.loadURL(url);
      return { action: 'deny' };
    }
    return { action: 'deny' };
  });

  win.webContents.on('will-navigate', (event, targetUrl) => {
    if (localBaseUrl && targetUrl.startsWith(localBaseUrl)) return;
    event.preventDefault();
    if (isAllowedExternalUrl(targetUrl)) {
      shell.openExternal(targetUrl);
    }
  });

  win.loadURL(startUrl);
  return win;
}

function navigateTo(routePath) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    const target = buildRouteUrl(routePath);
    if (target) mainWindow.loadURL(target);
  }
}

function buildAppMenu() {
  const template = [
    ...(process.platform === 'darwin'
      ? [{
          label: 'PROVADIA',
          submenu: [
            { role: 'about' },
            { type: 'separator' },
            { role: 'hide' },
            { role: 'hideOthers' },
            { role: 'unhide' },
            { type: 'separator' },
            { role: 'quit' },
          ],
        }]
      : []),
    {
      label: 'Civilization',
      submenu: [
        { label: 'Atlantis Harbor & 29 Worlds', accelerator: 'CmdOrCtrl+1', click: () => navigateTo('/') },
        { label: 'AI Surfer & 29 Living Tools', accelerator: 'CmdOrCtrl+2', click: () => navigateTo('/surfer.html') },
        { label: 'W13 Social Universe', accelerator: 'CmdOrCtrl+3', click: () => navigateTo('/w13_social_universe.html') },
        { label: 'W15 Agents City (238 Bodies)', accelerator: 'CmdOrCtrl+4', click: () => navigateTo('/w15_agents.html') },
        { label: 'W20 Wallet & DeFi Universe', accelerator: 'CmdOrCtrl+5', click: () => navigateTo('/wallet.html') },
        { label: 'W21 Blockchain & Chain 777111', accelerator: 'CmdOrCtrl+6', click: () => navigateTo('/w21_blockchain_world.html') },
        { label: 'PROVADIA Coin & Explorer', click: () => navigateTo('/coin.html') },
        { label: 'Living Mint (WA03)', accelerator: 'CmdOrCtrl+7', click: () => navigateTo('/mint.html') },
        { label: 'Harmonic Atlas (HA-E01)', accelerator: 'CmdOrCtrl+8', click: () => navigateTo('/ha_e01/') },
        { label: 'Operation Infinity (Eye of Eternity)', accelerator: 'CmdOrCtrl+9', click: () => navigateTo('/eye_of_eternity.html') },
        { label: 'Solnik Microtools Suite', click: () => navigateTo('/tools/') },
        { label: 'RPG Comms (Voice & Video)', click: () => navigateTo('/rpg_comms.html') },
        { label: 'Offline Computer (/computer)', click: () => navigateTo('/computer/') },
        { type: 'separator' },
        { label: 'Citizen Passport & Accounts', click: () => navigateTo('/passport.html') },
        { label: 'My Sovereign Home', click: () => navigateTo('/my_home.html') },
        { label: 'Living Map', click: () => navigateTo('/living_map.html') },
        { label: 'Customer Support', click: () => navigateTo('/support_panel.html') },
        { type: 'separator' },
        {
          label: 'Offline Mode (Air-Gapped Local Civilization)',
          type: 'checkbox',
          checked: offlineMode,
          click: async (menuItem) => {
            await applyOfflineMode(menuItem.checked);
          },
        },
        {
          label: 'Check for Updates...',
          click: async () => {
            const res = await checkForUpdates();
            if (!mainWindow || mainWindow.isDestroyed()) return;
            if (!res.ok) {
              dialog.showMessageBox(mainWindow, {
                type: 'info',
                title: 'PROVADIA Updates',
                message: `Current version: v${app.getVersion()}`,
                detail: `Could not reach update manifest (${res.error}). Offline civilization continues uninterrupted.`,
              });
            } else if (!res.updateAvailable) {
              dialog.showMessageBox(mainWindow, {
                type: 'info',
                title: 'PROVADIA Updates',
                message: `PROVADIA v${app.getVersion()} is up to date.`,
                detail: `Latest available release: v${res.latestVersion}.`,
              });
            } else {
              const choice = await dialog.showMessageBox(mainWindow, {
                type: 'question',
                buttons: ['Download & Verify Update', 'Later'],
                defaultId: 0,
                title: 'PROVADIA Update Available',
                message: `PROVADIA v${res.latestVersion} is available (installed: v${app.getVersion()}).`,
                detail: res.releaseNotes || 'SHA-256 integrity will be verified before launching the installer.',
              });
              if (choice.response === 0) {
                const dl = await downloadAndVerifyUpdate();
                if (dl.ok && dl.status === 'VERIFIED_READY_TO_INSTALL') {
                  await installVerifiedUpdate({ filePath: dl.filePath, silent: false });
                } else {
                  dialog.showErrorBox('PROVADIA Update Verification Failed', dl.error || 'Unknown error');
                }
              }
            }
          },
        },
        { type: 'separator' },
        { label: 'Open provadiacoin.com in Browser', click: () => shell.openExternal('https://provadiacoin.com') },
        ...(process.platform !== 'darwin' ? [{ type: 'separator' }, { role: 'quit' }] : []),
      ],
    },
    {
      label: 'Navigation',
      submenu: [
        { label: 'Back', accelerator: 'Alt+Left', click: () => { if (mainWindow && mainWindow.webContents.canGoBack()) mainWindow.webContents.goBack(); } },
        { label: 'Forward', accelerator: 'Alt+Right', click: () => { if (mainWindow && mainWindow.webContents.canGoForward()) mainWindow.webContents.goForward(); } },
        { role: 'reload' },
        { role: 'togglefullscreen' },
      ],
    },
    {
      label: 'Edit',
      submenu: [
        { role: 'cut' },
        { role: 'copy' },
        { role: 'paste' },
        { role: 'selectAll' },
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

// IPC handlers
ipcMain.handle('provadia:get-app-info', () => ({
  appName: app.getName(),
  appVersion: app.getVersion(),
  releaseId: `PROVADIA_FOUR_DOORS_v${app.getVersion().replace(/\./g, '_')}`,
  platform: process.platform,
  arch: process.arch,
  isPackaged: app.isPackaged,
  localBaseUrl,
  apiBase: API_LIVE_URL,
  rpcUrl: RPC_LIVE_URL,
  offlineMode,
  userDataPath: app.getPath('userData'),
}));

ipcMain.handle('provadia:navigate', async (_event, routePath) => {
  const target = buildRouteUrl(routePath);
  if (!target || !mainWindow || mainWindow.isDestroyed()) return { ok: false };
  await mainWindow.loadURL(target);
  return { ok: true, url: target };
});

ipcMain.handle('provadia:get-offline-mode', () => ({ offlineMode }));
ipcMain.handle('provadia:set-offline-mode', (_event, enabled) => applyOfflineMode(enabled));
ipcMain.handle('provadia:check-update', (_event, manifestUrl) => checkForUpdates(manifestUrl));
ipcMain.handle('provadia:download-update', (_event, manifestUrl) => downloadAndVerifyUpdate(manifestUrl));
ipcMain.handle('provadia:install-update', (_event, opts) => installVerifiedUpdate(opts));

ipcMain.handle('provadia:open-external', async (_event, targetUrl) => {
  if (!isAllowedExternalUrl(targetUrl)) {
    return { ok: false, error: 'URL_HOST_NOT_ALLOWLISTED' };
  }
  await shell.openExternal(targetUrl);
  return { ok: true };
});

process.env.PROVADIA_APP_VERSION = app.getVersion();

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(async () => {
    const siteDir = resolveSiteDir();
    const brandDir = resolveBrandSuiteDir();
    const srv = await startEmbeddedStaticServer(siteDir, brandDir);
    localServer = srv.server;
    localBaseUrl = srv.url;

    installOfflineInterceptor();
    buildAppMenu();

    splashWindow = createSplashWindow();
    const startUrl = buildRouteUrl('/');
    mainWindow = createMainWindow(startUrl);

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        mainWindow = createMainWindow(buildRouteUrl('/'));
      }
    });
  });

  app.on('before-quit', () => {
    if (localServer) {
      try { localServer.close(); } catch { /* ignore */ }
      localServer = null;
    }
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      app.quit();
    }
  });
}
