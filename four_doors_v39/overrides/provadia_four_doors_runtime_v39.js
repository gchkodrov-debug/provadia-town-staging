/**
 * PROVADIA Four Doors v39.0.0 — Cross-Platform Update & Offline Telemetry Helper
 * Bundled in all Four Doors packages (never alters live web site).
 */
(function () {
  'use strict';
  var CURRENT_VERSION = '39.0.0';
  var DEFAULT_MANIFEST = (window.__PROVADIA_SITE_CONFIG__ && window.__PROVADIA_SITE_CONFIG__.updateManifestUrl)
    || 'https://provadiacoin.com/provadia_four_doors_updates.json';

  function parseSemver(v) {
    var clean = String(v || '0.0.0').trim().replace(/^v/i, '').split('-')[0];
    var p = clean.split('.').map(function (n) { return parseInt(n, 10) || 0; });
    return [p[0] || 0, p[1] || 0, p[2] || 0];
  }
  function cmp(a, b) {
    var pa = parseSemver(a), pb = parseSemver(b);
    for (var i = 0; i < 3; i++) { if (pa[i] !== pb[i]) return pa[i] > pb[i] ? 1 : -1; }
    return 0;
  }

  window.PROVADIA_FOUR_DOORS = Object.freeze({
    version: CURRENT_VERSION,
    releaseId: 'PROVADIA_FOUR_DOORS_v39_0_0',
    sourceCommit: '8464fdc47f03364af32f26e504edf27e4a42b4f0',
    isNativeDoor: Boolean(window.PROVADIA_DESKTOP || (window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform())),
    platform: window.PROVADIA_DESKTOP ? ('desktop-' + window.PROVADIA_DESKTOP.platform)
      : (window.Capacitor && window.Capacitor.getPlatform ? ('mobile-' + window.Capacitor.getPlatform()) : 'web'),
    isOnline: function () { return typeof navigator !== 'undefined' ? navigator.onLine !== false : true; },
    checkForUpdates: async function (manifestUrl) {
      if (window.PROVADIA_DESKTOP && typeof window.PROVADIA_DESKTOP.checkForUpdates === 'function') {
        return window.PROVADIA_DESKTOP.checkForUpdates(manifestUrl || DEFAULT_MANIFEST);
      }
      var target = manifestUrl || DEFAULT_MANIFEST;
      try {
        var r = await fetch(target, { cache: 'no-store' });
        if (!r.ok) return { ok: false, error: 'HTTP_' + r.status, currentVersion: CURRENT_VERSION };
        var j = await r.json();
        var latest = String(j.latestVersion || j.version || CURRENT_VERSION);
        return {
          ok: true,
          currentVersion: CURRENT_VERSION,
          latestVersion: latest,
          updateAvailable: cmp(latest, CURRENT_VERSION) > 0,
          releaseNotes: j.releaseNotes || '',
          platforms: j.platforms || {},
        };
      } catch (e) {
        return { ok: false, error: (e && e.message) || 'OFFLINE_OR_UNREACHABLE', currentVersion: CURRENT_VERSION };
      }
    },
  });
})();
