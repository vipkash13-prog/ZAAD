#!/usr/bin/env bash
set -euo pipefail
umask 077
: "${CLOUDFLARE_ACCOUNT_ID:?Missing GitHub Secret CLOUDFLARE_ACCOUNT_ID}"
: "${CLOUDFLARE_API_TOKEN:?Missing GitHub Secret CLOUDFLARE_API_TOKEN}"
: "${ZAAD_PREVIEW_PASSWORD:?Missing GitHub Secret ZAAD_PREVIEW_PASSWORD}"
if ! auth_header="$(node --input-type=module -e '
  import {previewAuthorization} from "./worker.mjs";
  const authorization = previewAuthorization(process.env.ZAAD_PREVIEW_PASSWORD);
  if (!authorization) process.exit(1);
  process.stdout.write(authorization);
')"; then
  echo 'ZAAD_PREVIEW_PASSWORD must have at least 12 characters and at most 128 UTF-8 bytes, with no control characters.' >&2
  exit 1
fi


wrangler() { npm exec --yes --package wrangler@4.168.0 -- wrangler "$@"; }
output="$(wrangler deploy)"
url="$(grep -Eo 'https://zaad-private-preview\.[a-z0-9-]+\.workers\.dev' <<<"$output" | sort -u)"
[[ "$url" =~ ^https://zaad-private-preview\.[a-z0-9-]+\.workers\.dev$ ]]
printf '%s' "$ZAAD_PREVIEW_PASSWORD" | wrangler secret put ZAAD_PREVIEW_PASSWORD

work=$(mktemp -d)
trap 'rm -rf -- "$work"' EXIT
for attempt in {1..12}; do
  ready="$(curl -sS --max-time 15 -o /dev/null -w '%{http_code}' "$url/" || true)"
  [[ "$ready" != 401 ]] || break
  sleep 5
done
for path in / /index.html /app.js /tafseer.js /sw.js /manifest.webmanifest /adhan.mp3; do
  status="$(curl -sS --retry 4 --max-time 25 -o /dev/null -w '%{http_code}' "$url$path")"
  if [[ "$status" != 401 ]]; then
    printf 'Expected 401 for %s, received %s.\n' "$path" "$status" >&2
    exit 1
  fi
done
for asset in index.html app.js sw.js manifest.webmanifest; do
  path="/$asset"
  [[ "$asset" != index.html ]] || path="/"
  printf 'header = "Authorization: %s"\n' "$auth_header" |
    curl --config - -fsS --retry 4 --max-time 25 -o "$work/$asset" "$url$path"
  cmp "$work/$asset" "assets/$asset"
done
printf '\nPrivate preview verified: %s\n' "$url"
printf '### Private ZAAD preview\n\n[Open HTTPS preview](%s)\n' "$url" >> "${GITHUB_STEP_SUMMARY:-/dev/null}"
