#!/usr/bin/env bash
set -euo pipefail
umask 077
source_dir="$(dirname "$(realpath "$0")")"
build_tools="$ANDROID_HOME/build-tools/35.0.0"
platform="$ANDROID_HOME/platforms/android-35/android.jar"
work="$(mktemp -d "$RUNNER_TEMP/zaad-probe.XXXXXX")"
trap 'rm -rf "$work"' EXIT
mkdir "$work/classes"
javac --release 8 -cp "$platform" -d "$work/classes" "$source_dir/UpgradeProbe.java"
jar cf "$work/classes.jar" -C "$work/classes" .
"$build_tools/d8" --min-api 24 --lib "$platform" --output "$work" "$work/classes.jar"
"$build_tools/aapt2" link -I "$platform" --manifest "$source_dir/AndroidManifest.xml" -o "$work/unsigned.apk"
(cd "$work" && zip -q unsigned.apk classes.dex)
"$build_tools/zipalign" -f 4 "$work/unsigned.apk" "$work/aligned.apk"
"$build_tools/apksigner" sign --ks "$ZAAD_KEYSTORE_PATH" --ks-key-alias zaad-release \
  --ks-pass env:ZAAD_ANDROID_PASSWORD --key-pass env:ZAAD_ANDROID_PASSWORD \
  --out "$1" "$work/aligned.apk"
