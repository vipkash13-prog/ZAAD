#!/usr/bin/env bash
set -euo pipefail
: "${RUNNER_TEMP:?Expected GitHub runner temporary directory}"

stage() {
  local source="$1" name="$2" digest="$3"
  printf '%s  %s\n' "$digest" "$source" | sha256sum --check
  if (( $(wc -c < "$source") > 25 * 1024 * 1024 )); then
    printf '%s exceeds the Cloudflare static asset limit.\n' "$name" >&2
    exit 1
  fi
  install -m 0600 "$source" "assets/downloads/$name"
}

mkdir -p assets/downloads
stage "$RUNNER_TEMP/zaad-android/phone/release/app-phone-release.apk" ZAAD-Mobile.apk 306afcabbb2cfc8947c7428fed89b05411a684c32a5d27010e22945188be87e7
stage "$RUNNER_TEMP/zaad-android/tv/release/app-tv-release.apk" ZAAD-TV.apk 0222c2b3fa25a600541e3b4726002d65dfc682a730c4f8db08f839dc51f68c4a
stage "$RUNNER_TEMP/zaad-ios/ZAAD-iOS.ipa" ZAAD-iOS.ipa 4764949e4f1dc63fda7703dd3b7f24b38653424b6f06d19b89f27d5917dea39f
