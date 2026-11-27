#!/usr/bin/env bash
# Installs the previous signed release, then the new one with `adb install -r`.
# Android refuses an in-place update unless both carry the same signing certificate.
set -euo pipefail
previous="$1"; candidate="$2"; package=org.zaad.app
# The TV APK requires the leanback feature, so only the phone APK installs on this emulator.
for name in ZAAD-Mobile.apk; do
  adb uninstall "$package" >/dev/null 2>&1 || true
  adb install "$previous/$name" | grep -q Success
  adb shell am start -W -n "$package/.MainActivity" >/dev/null
  sleep 5
  before="$(adb shell dumpsys package "$package" | grep -E 'firstInstallTime|versionCode' | tr -d '\r')"
  grep -q 'versionCode=1000005' <<<"$before"
  adb install -r "$candidate/$name" | grep -q Success
  after="$(adb shell dumpsys package "$package" | grep -E 'firstInstallTime|versionCode' | tr -d '\r')"
  grep -q 'versionCode=1000006' <<<"$after"
  test "$(grep firstInstallTime <<<"$before")" = "$(grep firstInstallTime <<<"$after")"
  adb shell am start -W -n "$package/.MainActivity" | grep -q 'Status: ok'
  echo "PASS $name: v1.1.0 updated in place to v1.1.1 with the same certificate and install record."
done
