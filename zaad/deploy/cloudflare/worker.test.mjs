import {test} from 'node:test';
import assert from 'node:assert/strict';
import worker from './worker.mjs';

const origin = 'https://preview.example';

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

test('downloads are direct attachments without credentials', async () => {
  let requests = 0;
  const env = {ASSETS:{async fetch(request) {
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
    for (const method of ['GET', 'HEAD']) {
      const response = await worker.fetch(new Request(url, {method}), env);
      assert.equal(response.status, 200);
      assert.equal(response.headers.has('WWW-Authenticate'), false);
      assert.equal(response.headers.get('Content-Disposition'), 'attachment; filename="' + filename + '"');
    }
    assert.equal((await worker.fetch(new Request(url, {method:'POST'}), env)).status, 405);
  }
  assert.equal(requests, 6);
});

test('library data files are public, other paths under data are not', async () => {
  const env = {ASSETS:{async fetch() { return new Response('{}'); }}};
  assert.equal((await worker.fetch(new Request(origin + '/data/quiz.json'), env)).status, 200);
  assert.equal((await worker.fetch(new Request(origin + '/data/hadith-bukhari.json'), env)).status, 200);
  for (const path of ['/data/', '/data/QUIZ.json', '/data/x.json.gz', '/data/a/b.json']) {
    assert.equal((await worker.fetch(new Request(origin + path), env)).status, 404);
  }
});
