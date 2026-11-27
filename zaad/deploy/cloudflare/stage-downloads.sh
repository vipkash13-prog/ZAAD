#!/usr/bin/env bash
set -euo pipefail
: "${RUNNER_TEMP:?Expected GitHub runner temporary directory}"
source_dir="$RUNNER_TEMP/zaad-release-assets"
destination=zaad/deploy/cloudflare/assets/downloads
mkdir -p "$destination"
for name in ZAAD-TV.apk ZAAD-Mobile.apk ZAAD-iOS.ipa; do
  source="$source_dir/$name"
  digest="$(awk -F '\t' -v name="$name" '$1 == name { print $2 }' "$source_dir/digests.tsv")"
  [[ "$digest" =~ ^sha256:[a-f0-9]{64}$ ]]
  printf '%s  %s\n' "${digest#sha256:}" "$source" | sha256sum --check
  if (( $(wc -c < "$source") > 25 * 1024 * 1024 )); then
    printf '%s exceeds the Cloudflare static asset limit.\n' "$name" >&2
    exit 1
  fi
  install -m 0600 "$source" "$destination/$name"
done
