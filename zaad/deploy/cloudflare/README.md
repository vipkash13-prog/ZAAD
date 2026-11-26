# ZAAD private Web preview

This bundle uses Cloudflare Workers with Static Assets on the free plan.
It uses a `workers.dev` HTTPS URL and needs a Cloudflare account only for deployment.
The preview remains closed when its password secret is absent. Its Worker
must handle all routes before static assets, as defined by `run_worker_first = true`.

From the extracted directory on a trusted computer with Node.js:

```sh
umask 077
openssl rand -hex 24 > ../zaad-preview-password.txt
npx wrangler login
npx wrangler deploy
npx wrangler secret put ZAAD_PREVIEW_PASSWORD < ../zaad-preview-password.txt
```

Open the HTTPS URL reported by Wrangler and use the username `zaad` and the
separately stored password. Share the URL and password privately with testers.
The PWA can be installed from Safari using Add to Home Screen. Its offline cache
contains an authorized copy on each tester's device until they clear its site data.
Before distributing the URL, verify that a signed-out request to both `/` and
`/app.js` receives an authentication challenge and that an authorized browser
can open the preview and install the PWA.
