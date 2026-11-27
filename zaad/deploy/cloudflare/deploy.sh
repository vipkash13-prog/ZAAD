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
  [[ "$ready" != 200 ]] || break
  sleep 5
done
for asset in index.html app.js sw.js manifest.webmanifest tafseer.js adhan.mp3; do
  path="/$asset"
  [[ "$asset" != index.html ]] || path="/"
  curl -fsS --retry 4 --max-time 25 -D "$work/headers" -o "$work/$asset" "$url$path"
  ! grep -qi '^www-authenticate:' "$work/headers"
  cmp "$work/$asset" "assets/$asset"
done
for name in ZAAD-TV.apk ZAAD-Mobile.apk ZAAD-iOS.ipa; do
  path="/downloads/$name"
  for method in GET HEAD; do
    options=()
    [[ "$method" != HEAD ]] || options+=(--head)
    status="$(curl -sS "${options[@]}" --max-time 25 -D "$work/headers" -o /dev/null -w '%{http_code}' "$url$path")"
    [[ "$status" == 401 ]]
    grep -qi '^www-authenticate: Basic ' "$work/headers"
  done
  status="$(curl -sS --path-as-is --max-time 25 -o /dev/null -w '%{http_code}' "$url/$name")"
  [[ "$status" == 404 ]]
  printf 'header = "Authorization: %s"\n' "$auth_header" |
    curl --config - -fsS --retry 4 --max-time 60 -D "$work/headers" -o "$work/$name" "$url$path"
  grep -Fqi "content-disposition: attachment; filename=\"$name\"" "$work/headers"
  grep -qi '^cache-control: .*no-store' "$work/headers"
  cmp "$work/$name" "assets/downloads/$name"
done
printf '\nPublic preview and protected downloads verified: %s\n' "$url"
{
  printf '### ZAAD preview\n\n[Open HTTPS preview](%s/)\n' "$url"
  for name in ZAAD-TV.apk ZAAD-Mobile.apk ZAAD-iOS.ipa; do
    printf '\n- [%s](%s/downloads/%s)' "$name" "$url" "$name"
  done
  printf '\n'
} >> "${GITHUB_STEP_SUMMARY:-/dev/null}"
