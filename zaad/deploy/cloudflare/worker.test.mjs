import {test} from 'node:test';
import assert from 'node:assert/strict';
import worker, {previewAuthorization} from './worker.mjs';

test('authentication covers the HTML, scripts, service worker, and deep assets', async () => {
  const password = 'a'.repeat(48);
  const auth = 'Basic ' + btoa('zaad:' + password);
  let assetRequests = 0;
  const env = {ZAAD_PREVIEW_PASSWORD:password, ASSETS:{async fetch(request) {
    assert.equal(request.headers.has('Authorization'), false);
    assetRequests++;
    return new Response(request.method === 'HEAD' ? null : 'asset');
  }}};
  const redirect = await worker.fetch(new Request('http://preview.example/app.js'), env);
  assert.equal(redirect.status, 308);
  assert.equal(redirect.headers.get('Location'), 'https://preview.example/app.js');
  assert.equal(redirect.headers.has('WWW-Authenticate'), false);
  for (const path of ['/', '/index.html', '/app.js', '/sw.js', '/manifest.webmanifest', '/tafseer.js', '/adhan.mp3']) {
    const url = 'https://preview.example' + path;
    const request = new Request(url);
    assert.equal((await worker.fetch(request, {...env, ZAAD_PREVIEW_PASSWORD:undefined})).status, 503);
    const denied = await worker.fetch(request, env);
    assert.equal(denied.status, 401);
    assert.match(denied.headers.get('WWW-Authenticate'), /^Basic /);
    assert.equal((await worker.fetch(new Request(url, {headers:{Authorization:'Basic Zm9v'}}), env)).status, 401);
    assert.equal(assetRequests, 0);
  }
  const allowed = await worker.fetch(new Request('https://preview.example/', {headers:{Authorization:auth}}), env);
  assert.equal(await allowed.text(), 'asset');
  assert.equal(allowed.headers.get('Cache-Control'), 'private, no-store');
  assert.equal(allowed.headers.get('Vary'), 'Authorization');
  assert.equal((await worker.fetch(new Request('https://preview.example/sw.js', {method:'POST', headers:{Authorization:auth}}), env)).status, 405);
  assert.equal((await worker.fetch(new Request('https://preview.example/sw.js', {method:'HEAD', headers:{Authorization:auth}}), env)).status, 200);
  assert.equal(assetRequests, 2);
});

test('accepts strong non-hex passwords and tolerates copied line endings', () => {
  const password = 'Example-عربي:!42';
  const encoded = Buffer.from('zaad:' + password).toString('base64');
  assert.equal(previewAuthorization(password + '\r\n'), 'Basic ' + encoded);
  assert.equal(previewAuthorization('short'), null);
  assert.equal(previewAuthorization('long-password\nwith-break'), null);
});
