const responseHeaders = {
  'Cache-Control': 'private, no-store',
  'X-Robots-Tag': 'noindex, nofollow, noarchive',
};

const publicPaths = new Set([
  '/', '/index.html', '/app.js', '/style.css', '/hero.webp', '/icon-192.png',
  '/icon-512.png', '/manifest.webmanifest', '/sw.js', '/tafseer.js',
  '/adhan.mp3', '/LICENSE.txt', '/ADHAN-LICENSE.txt', '/DATA-LICENSES.txt',
]);
const downloads = new Map([
  ['/downloads/ZAAD-TV.apk', ['ZAAD-TV.apk', 'application/vnd.android.package-archive']],
  ['/downloads/ZAAD-Mobile.apk', ['ZAAD-Mobile.apk', 'application/vnd.android.package-archive']],
  ['/downloads/ZAAD-iOS.ipa', ['ZAAD-iOS.ipa', 'application/octet-stream']],
]);

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.protocol !== 'https:') {
      url.protocol = 'https:';
      return new Response(null, {status:308, headers:{...responseHeaders, Location:url.href}});
    }
    const path = url.pathname;
    const download = downloads.get(path);
    if (!download && !publicPaths.has(path) && !/^\/data\/[a-z0-9-]+\.json$/.test(path)) {
      return new Response('Not found.', {status:404, headers:responseHeaders});
    }
    if (!['GET', 'HEAD'].includes(request.method)) {
      return new Response(null, {status:405, headers:{...responseHeaders, Allow:'GET, HEAD'}});
    }
    const headers = new Headers(request.headers);
    headers.delete('Authorization');
    const assetUrl = new URL(path, url.origin);
    const response = await env.ASSETS.fetch(new Request(assetUrl, {method:request.method, headers}));
    const outputHeaders = new Headers(response.headers);
    for (const [name, value] of Object.entries(responseHeaders)) outputHeaders.set(name, value);
    if (download && response.ok) {
      const [filename, type] = download;
      outputHeaders.set('Content-Disposition', 'attachment; filename="' + filename + '"');
      outputHeaders.set('Content-Type', type);
      outputHeaders.set('X-Content-Type-Options', 'nosniff');
    }
    return new Response(response.body, {status:response.status, statusText:response.statusText, headers:outputHeaders});
  },
};
