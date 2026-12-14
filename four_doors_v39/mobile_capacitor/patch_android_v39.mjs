/**
 * Patches Capacitor-generated Android Gradle project for PROVADIA Four Doors v39.0.0
 * - Applies golden PROVADIA coin icons/splash, network_security_config.xml, colors/strings/styles
 * - Enforces INTERNET-only permission, cleartextTrafficPermitted=false, provadia:// deep link
 * - Sets minSdk 26, targetSdk 35, compileSdk 35, versionCode/versionName
 * - Configures v2+v3 release APK signing via env vars (ephemeral keystore, zero secrets committed)
 */

import fs from 'node:fs';
import path from 'node:path';

const mobDir = path.resolve(process.cwd());
const versionName = process.env.PROVADIA_ANDROID_VERSION_NAME || '39.0.0';
const versionCode = Number.parseInt(process.env.PROVADIA_ANDROID_VERSION_CODE || '39000', 10);

function copyRecursive(src, dst) {
  fs.mkdirSync(dst, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, entry.name);
    const d = path.join(dst, entry.name);
    if (entry.isDirectory()) copyRecursive(s, d);
    else fs.copyFileSync(s, d);
  }
}

// 1. Overlay golden coin icons, splash, colors, strings, styles, network_security_config, AndroidManifest, MainActivity
const overlayMain = path.join(mobDir, 'overlays', 'android_main');
const targetMain = path.join(mobDir, 'android', 'app', 'src', 'main');
copyRecursive(path.join(overlayMain, 'res'), path.join(targetMain, 'res'));
fs.copyFileSync(path.join(overlayMain, 'AndroidManifest.xml'), path.join(targetMain, 'AndroidManifest.xml'));
const mainActSrc = path.join(overlayMain, 'MainActivity.java');
if (fs.existsSync(mainActSrc)) {
  const mainActDst = path.join(targetMain, 'java', 'com', 'provadiacoin', 'civilization', 'MainActivity.java');
  fs.mkdirSync(path.dirname(mainActDst), { recursive: true });
  fs.copyFileSync(mainActSrc, mainActDst);
}

// Remove Capacitor default splash/ic_launcher webp/xml files that would collide with our PNGs/colors!
const resDir = path.join(targetMain, 'res');
for (const dir of fs.readdirSync(resDir)) {
  const full = path.join(resDir, dir);
  if (!fs.statSync(full).isDirectory()) continue;
  for (const f of fs.readdirSync(full)) {
    if (dir.startsWith('mipmap-') && (f.endsWith('.webp') || f === 'ic_launcher_foreground.png' || f === 'ic_launcher_background.png')) {
      fs.unlinkSync(path.join(full, f));
    }
    if ((dir === 'drawable-v24' || dir === 'drawable') && f === 'ic_launcher_foreground.xml') {
      fs.unlinkSync(path.join(full, f));
    }
    if ((dir.startsWith('drawable-port-') || dir.startsWith('drawable-land-')) && f === 'splash.png') {
      fs.copyFileSync(path.join(overlayMain, 'res', 'drawable', 'splash.png'), path.join(full, f));
    }
  }
}

// Delete duplicate ic_launcher_background.xml (colors.xml already defines #06111c)
const bgXml = path.join(resDir, 'values', 'ic_launcher_background.xml');
if (fs.existsSync(bgXml)) {
  fs.unlinkSync(bgXml);
}

// 2. Patch variables.gradle (minSdk 26, compileSdk 35, targetSdk 35)
const varsFile = path.join(mobDir, 'android', 'variables.gradle');
if (fs.existsSync(varsFile)) {
  let vars = fs.readFileSync(varsFile, 'utf8');
  vars = vars.replace(/minSdkVersion\s*=\s*\d+/, 'minSdkVersion = 26');
  vars = vars.replace(/compileSdkVersion\s*=\s*\d+/, 'compileSdkVersion = 35');
  vars = vars.replace(/targetSdkVersion\s*=\s*\d+/, 'targetSdkVersion = 35');
  fs.writeFileSync(varsFile, vars, 'utf8');
}

// 3. Patch android/app/build.gradle (versionCode, versionName, release signingConfig)
const appGradleFile = path.join(mobDir, 'android', 'app', 'build.gradle');
let gradle = fs.readFileSync(appGradleFile, 'utf8');
gradle = gradle.replace(/versionCode\s+\d+/, `versionCode ${versionCode}`);
gradle = gradle.replace(/versionName\s+"[^"]*"/, `versionName "${versionName}"`);

if (!gradle.includes('noCompress')) {
  gradle = gradle.replace(
    /android\s*\{/,
    "android {\n    androidResources {\n        noCompress += ['mp4', 'webm', 'mp3', 'wav', 'ogg']\n    }"
  );
}
if (!gradle.includes('PROVADIA_KS_PATH')) {
  const signingBlock = `
    signingConfigs {
        release {
            if (System.getenv("PROVADIA_KS_PATH")) {
                storeFile file(System.getenv("PROVADIA_KS_PATH"))
                storePassword System.getenv("PROVADIA_KS_PASS")
                keyAlias System.getenv("PROVADIA_KS_ALIAS")
                keyPassword System.getenv("PROVADIA_KS_PASS")
                enableV1Signing true
                enableV2Signing true
                enableV3Signing true
            }
        }
    }
    buildTypes {
        release {
            signingConfig signingConfigs.release`;
  gradle = gradle.replace(/buildTypes\s*\{\s*release\s*\{/, signingBlock);
}
fs.writeFileSync(appGradleFile, gradle, 'utf8');
console.log(`ANDROID_PATCHED versionName=${versionName} versionCode=${versionCode}`);
