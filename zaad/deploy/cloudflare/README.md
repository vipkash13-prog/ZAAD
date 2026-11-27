# ZAAD Web preview

The HTTPS preview uses Cloudflare Workers with Static Assets on the free plan.
Safari can open the app and its PWA resources without an account. The three
`/downloads/` links require the username `zaad` and the existing preview
password. Share the password separately. Keep `run_worker_first = true` so the
Worker checks the download credentials before the static asset binding.
The service worker caches the public app assets only.

## GitHub Actions

Run **ZAAD builds** from `alpha-2` with `deploy_private_web` enabled and
`sign_android` disabled. The workflow uses the existing
`CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN`, and `ZAAD_PREVIEW_PASSWORD`
GitHub Secrets. It stages pinned build artifacts after checking their SHA-256
digests. Binaries stay out of the source tree. After deployment it checks
unauthenticated access to the app, the download authentication challenges,
and exact file bytes after authentication.

Run `verify_private_web` separately to exercise the public preview in mobile
WebKit. The arm64 iPhone IPA is unsigned and requires Apple signing and device
provisioning before installation.
