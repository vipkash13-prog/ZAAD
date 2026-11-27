#!/usr/bin/env bash
# Installs the previous signed release, then the new one with `adb install -r`.
# Android refuses an in-place update unless both carry the same signing certificate.
set -euo pipefail
previous="$1"; candidate="$2"; package=org.zaad.app
for name in ZAAD-Mobile.apk ZAAD-TV.apk; do
  adb uninstall "$package" >/dev/null 2>&1 || true
  adb install "$previous/$name" | grep -q Success
  adb shell am start -W -n "$package/.MainActivity" >/dev/null
  sleep 5
  before="$(adb shell dumpsys package "$package" | grep -E 'firstInstallTime|versionCode' | tr -d '\r')"
  grep -q 'versionCode=1000004' <<<"$before"
  adb install -r "$candidate/$name" | grep -q Success
  after="$(adb shell dumpsys package "$package" | grep -E 'firstInstallTime|versionCode' | tr -d '\r')"
  grep -q 'versionCode=1000005' <<<"$after"
  test "$(grep firstInstallTime <<<"$before")" = "$(grep firstInstallTime <<<"$after")"
  adb shell am start -W -n "$package/.MainActivity" | grep -q 'Status: ok'
  echo "PASS $name: v1.0.0 updated in place to v1.1.0 with the same certificate and install record."
done
