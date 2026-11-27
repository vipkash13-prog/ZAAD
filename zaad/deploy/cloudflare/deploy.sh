#!/usr/bin/env bash
set -euo pipefail
umask 077
: "${CLOUDFLARE_ACCOUNT_ID:?Missing GitHub Secret CLOUDFLARE_ACCOUNT_ID}"
: "${CLOUDFLARE_API_TOKEN:?Missing GitHub Secret CLOUDFLARE_API_TOKEN}"
wrangler() { npm exec --yes --package wrangler@4.168.0 -- wrangler "$@"; }
output="$(wrangler deploy)"
url="$(grep -Eo 'https://zaad-private-preview\.[a-z0-9-]+\.workers\.dev' <<<"$output" | sort -u)"
[[ "$url" =~ ^https://zaad-private-preview\.[a-z0-9-]+\.workers\.dev$ ]]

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
  status="$(curl -sS --head --max-time 25 -D "$work/headers" -o /dev/null -w '%{http_code}' "$url$path")"
  [[ "$status" == 200 ]]
  ! grep -qi '^www-authenticate:' "$work/headers"
  status="$(curl -sS --path-as-is --max-time 25 -o /dev/null -w '%{http_code}' "$url/$name")"
  [[ "$status" == 404 ]]
  curl -fsS --retry 4 --max-time 60 -D "$work/headers" -o "$work/$name" "$url$path"
  ! grep -qi '^www-authenticate:' "$work/headers"
  grep -Fqi "content-disposition: attachment; filename=\"$name\"" "$work/headers"
  grep -qi '^cache-control: .*no-store' "$work/headers"
  cmp "$work/$name" "assets/downloads/$name"
done
printf '\nPublic preview and direct downloads verified: %s\n' "$url"
{
  printf '### ZAAD preview\n\n[Open HTTPS preview](%s/)\n' "$url"
  for name in ZAAD-TV.apk ZAAD-Mobile.apk ZAAD-iOS.ipa; do
    printf '\n- [%s](%s/downloads/%s)' "$name" "$url" "$name"
  done
  printf '\n'
} >> "${GITHUB_STEP_SUMMARY:-/dev/null}"
