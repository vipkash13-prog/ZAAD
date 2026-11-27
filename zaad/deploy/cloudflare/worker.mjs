const encoder = new TextEncoder();
const privateHeaders = {
  'Cache-Control': 'private, no-store',
  'Vary': 'Authorization',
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

export function previewAuthorization(password) {
  if (typeof password !== 'string') return null;
  const value = password.replace(/[\r\n]+$/, '');
  const bytes = encoder.encode(value);
  if ([...value].length < 12 || bytes.length > 128 || /[\x00-\x1f\x7f]/.test(value)) return null;
  return 'Basic ' + btoa(String.fromCharCode(...encoder.encode('zaad:' + value)));
}

async function matches(left, right) {
  const hashes = await Promise.all([left, right].map(value =>
    crypto.subtle.digest('SHA-256', encoder.encode(value))
  ));
  const [a, b] = hashes.map(hash => new Uint8Array(hash));
  let difference = 0;
  for (let i = 0; i < a.length; i++) difference |= a[i] ^ b[i];
  return difference === 0;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.protocol !== 'https:') {
      url.protocol = 'https:';
      return new Response(null, {status:308, headers:{...privateHeaders, Location:url.href}});
    }
    const path = url.pathname;
    const download = downloads.get(path);
    if (!download && !publicPaths.has(path)) {
      return new Response('Not found.', {status:404, headers:privateHeaders});
    }
    if (!['GET', 'HEAD'].includes(request.method)) {
      return new Response(null, {status:405, headers:{...privateHeaders, Allow:'GET, HEAD'}});
    }
    if (download) {
      const expected = previewAuthorization(env.ZAAD_PREVIEW_PASSWORD);
      if (!expected) {
        return new Response('Private downloads are unavailable.', {status:503, headers:privateHeaders});
      }
      const authorization = request.headers.get('Authorization') || '';
      const credentials = /^Basic ([A-Za-z0-9+/]{1,256}={0,2})$/i.exec(authorization);
      if (!credentials || !(await matches(credentials[1], expected.slice(6)))) {
        return new Response('Enter the ZAAD preview password to download.', {
          status:401,
          headers:{...privateHeaders, 'WWW-Authenticate':'Basic realm="ZAAD downloads", charset="UTF-8"'},
        });
      }
    }
    const headers = new Headers(request.headers);
    headers.delete('Authorization');
    const assetUrl = new URL(path, url.origin);
    const response = await env.ASSETS.fetch(new Request(assetUrl, {method:request.method, headers}));
    const outputHeaders = new Headers(response.headers);
    for (const [name, value] of Object.entries(privateHeaders)) outputHeaders.set(name, value);
    if (download && response.ok) {
      const [filename, type] = download;
      outputHeaders.set('Content-Disposition', 'attachment; filename="' + filename + '"');
      outputHeaders.set('Content-Type', type);
      outputHeaders.set('X-Content-Type-Options', 'nosniff');
    }
    return new Response(response.body, {status:response.status, statusText:response.statusText, headers:outputHeaders});
  },
};
