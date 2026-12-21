/**
 * PROVADIA Five Doors v59.0.0 — Cross-Platform Update, Strict ED25519 (zip215: false) Silent OTA Helper
 * Bundled into all 5 Native Packages (Windows .exe, Mac .dmg, Dedicated iPad, iPhone, Android .apk).
 */
(function () {
  'use strict';
  var CURRENT_VERSION = '59.0.0';
  var DEFAULT_OTA_MANIFEST = 'https://api.provadiacoin.com/api/ota/latest-manifest.json';

  function spkiPemToBuf(pem) {
    var b64 = String(pem || '').replace(/-----[^-]+-----/g, '').replace(/\s+/g, '');
    var bin = atob(b64);
    var out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out.buffer;
  }

  function b64ToBytes(b64) {
    var bin = atob(String(b64 || ''));
    var out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  async function sha256Hex(str) {
    var dig = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(str));
    return Array.from(new Uint8Array(dig)).map(function (b) { return b.toString(16).padStart(2, '0'); }).join('');
  }

  window.PROVADIA_FOUR_DOORS = Object.freeze({
    version: CURRENT_VERSION,
    releaseId: 'PROVADIA_V59_0_0_LIVE',
    isNativeDoor: Boolean(window.PROVADIA_DESKTOP || (window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform())),
    platform: window.PROVADIA_DESKTOP ? ('desktop-' + window.PROVADIA_DESKTOP.platform)
      : (window.Capacitor && window.Capacitor.getPlatform ? ('mobile-' + window.Capacitor.getPlatform()) : 'web'),
    isOnline: function () { return typeof navigator !== 'undefined' ? navigator.onLine !== false : true; },
    checkForUpdates: async function (manifestUrl) {
      var target = manifestUrl || DEFAULT_OTA_MANIFEST;
      try {
        var r = await fetch(target, { cache: 'no-store' });
        if (!r.ok) return { ok: false, rollbackToLkg: true, error: 'HTTP_' + r.status, currentVersion: CURRENT_VERSION };
        var m = await r.json();
        var chunks = Array.isArray(m.chunks) ? m.chunks : [];
        var root = await sha256Hex(chunks.map(function (c) { return c.path + ':' + c.sha256; }).join('|'));
        if (root !== m.merkleRootSha256) {
          return { ok: false, verified: false, rollbackToLkg: true, reason: 'MERKLE_ROOT_MISMATCH', currentVersion: CURRENT_VERSION };
        }
        var sigBytes = b64ToBytes(m.ed25519SignatureBase64);
        if (sigBytes.length !== 64) {
          return { ok: false, verified: false, rollbackToLkg: true, reason: 'INVALID_ED25519_SIG_LEN', currentVersion: CURRENT_VERSION };
        }
        var ver = String(m.version || '');
        var prefix = ver.indexOf('59.') === 0 ? 'PROVADIA_OTA_V59'
          : (ver.indexOf('58.') === 0 ? 'PROVADIA_OTA_V58'
          : (ver.indexOf('57.') === 0 ? 'PROVADIA_OTA_V57'
          : (ver.indexOf('56.') === 0 ? 'PROVADIA_OTA_V56'
          : (ver.indexOf('55.') === 0 ? 'PROVADIA_OTA_V55'
          : (ver.indexOf('54.') === 0 ? 'PROVADIA_OTA_V54'
          : (ver.indexOf('53.') === 0 ? 'PROVADIA_OTA_V53'
          : (ver.indexOf('52.') === 0 ? 'PROVADIA_OTA_V52' : 'PROVADIA_OTA_V51')))))));
        var key = await crypto.subtle.importKey('spki', spkiPemToBuf(m.ed25519PublicKeyPem), { name: 'Ed25519' }, false, ['verify']);
        var sigOk = await crypto.subtle.verify(
          'Ed25519',
          key,
          sigBytes,
          new TextEncoder().encode(prefix + '|' + m.version + '|' + m.releaseId + '|' + root)
        );
        if (!sigOk) {
          return { ok: false, verified: false, rollbackToLkg: true, reason: 'ED25519_SIG_INVALID', currentVersion: CURRENT_VERSION };
        }
        return {
          ok: true,
          verified: true,
          rollbackToLkg: false,
          currentVersion: CURRENT_VERSION,
          latestVersion: m.latestVersion || m.version,
          updateAvailable: (m.latestVersion || m.version) !== CURRENT_VERSION,
          merkleRootSha256: root,
          totalDeltaBytes: m.totalDeltaBytes,
          under5MbDeltaBudget: Boolean(m.under5MbDeltaBudget),
        };
      } catch (err) {
        return { ok: false, rollbackToLkg: true, error: String(err && err.message ? err.message : err), currentVersion: CURRENT_VERSION };
      }
    },
  });
})();
