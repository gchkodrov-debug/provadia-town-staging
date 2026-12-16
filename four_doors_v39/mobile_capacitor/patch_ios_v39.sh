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

# 2. Update Info.plist cleanly via PlistBuddy
PB="/usr/libexec/PlistBuddy"
set_or_add() {
  local key="$1" type="$2" val="$3"
  "$PB" -c "Set :$key $val" "$PLIST" 2>/dev/null || "$PB" -c "Add :$key $type $val" "$PLIST"
}

set_or_add "CFBundleDisplayName" string "PROVADIA"
set_or_add "CFBundleName" string "PROVADIA"
set_or_add "CFBundleShortVersionString" string "39.0.0"
set_or_add "CFBundleVersion" string "39000"
set_or_add "ITSAppUsesNonExemptEncryption" bool "false"
set_or_add "UIStatusBarStyle" string "UIStatusBarStyleLightContent"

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

# Ensure Xcode pbxproj MARKETING_VERSION / CURRENT_PROJECT_VERSION match 39.0.0 / 39000
PBX="$MOB_DIR/ios/App/App.xcodeproj/project.pbxproj"
if [ -f "$PBX" ]; then
  sed -i '' 's/MARKETING_VERSION = [^;]*;/MARKETING_VERSION = 39.0.0;/g' "$PBX"
  sed -i '' 's/CURRENT_PROJECT_VERSION = [^;]*;/CURRENT_PROJECT_VERSION = 39000;/g' "$PBX"
fi

echo "IOS_PATCHED version=39.0.0 build=39000"
