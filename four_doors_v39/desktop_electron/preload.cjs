/**
 * PROVADIA Desktop Preload Bridge (v39.0.0)
 * Context-Isolated · Sandboxed · Zero Node APIs Exposed
 */

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('PROVADIA_DESKTOP', Object.freeze({
  isDesktopApp: true,
  appVersion: process.env.PROVADIA_APP_VERSION || '39.0.0',
  releaseId: 'PROVADIA_FOUR_DOORS_v39_0_0',
  platform: process.platform,
  arch: process.arch,
  chain777111Rpc: 'https://rpc.provadiacoin.com',
  apiBase: 'https://api.provadiacoin.com',
  getAppInfo: () => ipcRenderer.invoke('provadia:get-app-info'),
  navigate: (routePath) => ipcRenderer.invoke('provadia:navigate', String(routePath || '/')),
  getOfflineMode: () => ipcRenderer.invoke('provadia:get-offline-mode'),
  setOfflineMode: (enabled) => ipcRenderer.invoke('provadia:set-offline-mode', Boolean(enabled)),
  checkForUpdates: (manifestUrl) => ipcRenderer.invoke('provadia:check-update', manifestUrl ? String(manifestUrl) : null),
  downloadAndVerifyUpdate: (manifestUrl) => ipcRenderer.invoke('provadia:download-update', manifestUrl ? String(manifestUrl) : null),
  installVerifiedUpdate: (filePath, opts) => ipcRenderer.invoke('provadia:install-update', { filePath: String(filePath || ''), silent: Boolean(opts && opts.silent) }),
  openExternal: (url) => ipcRenderer.invoke('provadia:open-external', String(url || '')),
}));
