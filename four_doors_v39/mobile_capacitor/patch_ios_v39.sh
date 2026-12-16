#!/usr/bin/env bash
set -euo pipefail

MOB_DIR="$(pwd)"
APP_DIR="$MOB_DIR/ios/App/App"
OVERLAY_DIR="$MOB_DIR/overlays/ios_app"
PLIST="$APP_DIR/Info.plist"

# 1. Copy Golden PROVADIA Coin AppIcon.appiconset, Splash.imageset, LaunchScreen.storyboard, PrivacyInfo.xcprivacy
rm -rf "$APP_DIR/Assets.xcassets/AppIcon.appiconset"
cp -R "$OVERLAY_DIR/Assets.xcassets/AppIcon.appiconset" "$APP_DIR/Assets.xcassets/AppIcon.appiconset"
rm -rf "$APP_DIR/Assets.xcassets/Splash.imageset"
cp -R "$OVERLAY_DIR/Assets.xcassets/Splash.imageset" "$APP_DIR/Assets.xcassets/Splash.imageset"
cp "$OVERLAY_DIR/Base.lproj/LaunchScreen.storyboard" "$APP_DIR/Base.lproj/LaunchScreen.storyboard"
cp "$OVERLAY_DIR/PrivacyInfo.xcprivacy" "$APP_DIR/PrivacyInfo.xcprivacy"

# 1B. Ensure Dedicated iPad Pro 167x167 (83.5x83.5@2x) & iPad 152x152 (76x76@2x) + iPhone 180x180 Coin Icons exist
ICON_DIR="$APP_DIR/Assets.xcassets/AppIcon.appiconset"
SRC_1024=$(find "$ICON_DIR" -name "*.png" | head -n 1 || true)
if [ -n "$SRC_1024" ] && command -v sips >/dev/null 2>&1; then
  sips -z 167 167 "$SRC_1024" --out "$ICON_DIR/icon-ipad-pro-167.png" >/dev/null
  sips -z 152 152 "$SRC_1024" --out "$ICON_DIR/icon-ipad-152.png" >/dev/null
  sips -z 180 180 "$SRC_1024" --out "$ICON_DIR/icon-iphone-180.png" >/dev/null
  node -e "
    const fs = require('fs');
    const p = process.argv[1] + '/Contents.json';
    const j = fs.existsSync(p) ? JSON.parse(fs.readFileSync(p,'utf8')) : { images: [], info: { version: 1, author: 'xcode' } };
    j.images = j.images || [];
    const ensure = (entry) => {
      if (!j.images.some(x => x.size === entry.size && x.scale === entry.scale && x.idiom === entry.idiom)) j.images.push(entry);
    };
    ensure({ size: '83.5x83.5', idiom: 'ipad', filename: 'icon-ipad-pro-167.png', scale: '2x' });
    ensure({ size: '76x76', idiom: 'ipad', filename: 'icon-ipad-152.png', scale: '2x' });
    ensure({ size: '60x60', idiom: 'iphone', filename: 'icon-iphone-180.png', scale: '3x' });
    fs.writeFileSync(p, JSON.stringify(j, null, 2) + '\n');
  " "$ICON_DIR"
fi

# 2. Update Info.plist cleanly via PlistBuddy (UIDeviceFamily [1, 2] Universal iPhone + iPad Edition)
PB="/usr/libexec/PlistBuddy"
set_or_add() {
  local key="$1" type="$2" val="$3"
  "$PB" -c "Set :$key $val" "$PLIST" 2>/dev/null || "$PB" -c "Add :$key $type $val" "$PLIST"
}

set_or_add "CFBundleDisplayName" string "PROVADIA"
set_or_add "CFBundleName" string "PROVADIA"
set_or_add "CFBundleShortVersionString" string "48.0.0"
set_or_add "CFBundleVersion" string "48000"
set_or_add "ITSAppUsesNonExemptEncryption" bool "false"
set_or_add "UIStatusBarStyle" string "UIStatusBarStyleLightContent"

"$PB" -c "Delete :UIDeviceFamily" "$PLIST" 2>/dev/null || true
"$PB" -c "Add :UIDeviceFamily array" "$PLIST"
"$PB" -c "Add :UIDeviceFamily:0 integer 1" "$PLIST"
"$PB" -c "Add :UIDeviceFamily:1 integer 2" "$PLIST"

# Custom URL scheme provadia://
"$PB" -c "Delete :CFBundleURLTypes" "$PLIST" 2>/dev/null || true
"$PB" -c "Add :CFBundleURLTypes array" "$PLIST"
"$PB" -c "Add :CFBundleURLTypes:0 dict" "$PLIST"
"$PB" -c "Add :CFBundleURLTypes:0:CFBundleTypeRole string Editor" "$PLIST"
"$PB" -c "Add :CFBundleURLTypes:0:CFBundleURLName string com.provadiacoin.civilization" "$PLIST"
"$PB" -c "Add :CFBundleURLTypes:0:CFBundleURLSchemes array" "$PLIST"
"$PB" -c "Add :CFBundleURLTypes:0:CFBundleURLSchemes:0 string provadia" "$PLIST"

# External wallet query schemes
"$PB" -c "Delete :LSApplicationQueriesSchemes" "$PLIST" 2>/dev/null || true
"$PB" -c "Add :LSApplicationQueriesSchemes array" "$PLIST"
"$PB" -c "Add :LSApplicationQueriesSchemes:0 string metamask" "$PLIST"
"$PB" -c "Add :LSApplicationQueriesSchemes:1 string phantom" "$PLIST"

# App Transport Security (strict TLS 1.2+, no arbitrary cleartext)
"$PB" -c "Delete :NSAppTransportSecurity" "$PLIST" 2>/dev/null || true
"$PB" -c "Add :NSAppTransportSecurity dict" "$PLIST"
"$PB" -c "Add :NSAppTransportSecurity:NSAllowsArbitraryLoads bool false" "$PLIST"

PBX="$MOB_DIR/ios/App/App.xcodeproj/project.pbxproj"
if [ -f "$PBX" ]; then
  sed -i '' 's/MARKETING_VERSION = [^;]*;/MARKETING_VERSION = 48.0.0;/g' "$PBX"
  sed -i '' 's/CURRENT_PROJECT_VERSION = [^;]*;/CURRENT_PROJECT_VERSION = 48000;/g' "$PBX"
  sed -i '' 's/TARGETED_DEVICE_FAMILY = [^;]*;/TARGETED_DEVICE_FAMILY = "1,2";/g' "$PBX"
fi

echo "IOS_IPAD_UNIVERSAL_PATCHED version=48.0.0 build=48000 UIDeviceFamily=[1,2]"
