import {test} from 'node:test';
import assert from 'node:assert/strict';
import worker, {previewAuthorization} from './worker.mjs';

const origin = 'https://preview.example';
const password = 'Example-عربي:!42';
const authorization = previewAuthorization(password);

test('serves only the known app shell without a password', async () => {
  const seen = [];
  const env = {ASSETS:{async fetch(request) {
    seen.push(new URL(request.url).pathname);
    return new Response('app');
  }}};
  for (const path of ['/', '/index.html', '/app.js', '/sw.js', '/manifest.webmanifest', '/tafseer.js', '/adhan.mp3']) {
    const response = await worker.fetch(new Request(origin + path), env);
    assert.equal(response.status, 200);
    assert.equal(response.headers.has('WWW-Authenticate'), false);
  }
  assert.equal(seen.length, 7);
  for (const path of ['/downloads', '/downloads%2FZAAD-TV.apk', '/ZAAD-TV.apk', '/downloads//ZAAD-TV.apk', '/.git/config']) {
    assert.equal((await worker.fetch(new Request(origin + path), env)).status, 404);
  }
  assert.equal(seen.length, 7);
});

test('download requests fail closed and authenticated downloads are attachments', async () => {
  let requests = 0;
  const env = {ZAAD_PREVIEW_PASSWORD:password, ASSETS:{async fetch(request) {
    assert.equal(request.headers.has('Authorization'), false);
    assert.equal(new URL(request.url).search, '');
    requests++;
    return new Response(null);
  }}};
  const redirect = await worker.fetch(new Request('http://preview.example/downloads/ZAAD-TV.apk'), env);
  assert.equal(redirect.status, 308);
  assert.equal(redirect.headers.get('Location'), origin + '/downloads/ZAAD-TV.apk');
  assert.equal(redirect.headers.has('WWW-Authenticate'), false);
  for (const filename of ['ZAAD-TV.apk', 'ZAAD-Mobile.apk', 'ZAAD-iOS.ipa']) {
    const url = origin + '/downloads/' + filename + '?unused=1';
    const request = new Request(url);
    assert.equal((await worker.fetch(request, {...env, ZAAD_PREVIEW_PASSWORD:undefined})).status, 503);
    for (const method of ['GET', 'HEAD']) {
      const denied = await worker.fetch(new Request(url, {method}), env);
      assert.equal(denied.status, 401);
      assert.match(denied.headers.get('WWW-Authenticate'), /^Basic /);
    }
    assert.equal((await worker.fetch(new Request(url, {headers:{Authorization:'Basic Zm9v'}}), env)).status, 401);
    assert.equal((await worker.fetch(new Request(url, {method:'POST', headers:{Authorization:authorization}}), env)).status, 405);
    const allowed = await worker.fetch(new Request(url, {headers:{Authorization:authorization}}), env);
    assert.equal(allowed.headers.get('Content-Disposition'), 'attachment; filename="' + filename + '"');
    assert.equal(allowed.headers.get('Cache-Control'), 'private, no-store');
    assert.equal(allowed.headers.get('Vary'), 'Authorization');
  }
  assert.equal(requests, 3);
});

test('accepts strong non-hex passwords and tolerates copied line endings', () => {
  const encoded = Buffer.from('zaad:' + password).toString('base64');
  assert.equal(previewAuthorization(password + '\r\n'), 'Basic ' + encoded);
  assert.equal(previewAuthorization('short'), null);
  assert.equal(previewAuthorization('long-password\nwith-break'), null);
});
