import {test} from 'node:test';
import assert from 'node:assert/strict';
import worker from './worker.mjs';
import {origin as canonicalOrigin, prepareArabicPage} from './seo.mjs';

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

test('error reports are validated, rate limited and relayed to the project inbox', async () => {
  const { handleReport, REPORT_API, REPORT_TO } = await import('./worker.mjs');
  const env = {RESEND_API_KEY:'re_test'};
  const sent = [];
  const fetcher = async (url, init) => { sent.push([url, JSON.parse(init.body), init.headers]); return Response.json({id:'email-1'}); };
  const post = (body, ip = '1.1.1.1') => new Request(origin + '/api/report', {method:'POST', body:JSON.stringify(body), headers:{'Content-Type':'application/json', 'CF-Connecting-IP':ip}});
  const good = {section:'الأحاديث', description:'رقم الحديث في العنوان غير صحيح', source:'صحيح البخاري ١', elapsed:9000, website:''};
  assert.equal((await handleReport(new Request(origin + '/api/report', {method:'OPTIONS'}))).status, 204);
  const ok = await handleReport(post(good), env, fetcher, 1e6);
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get('Access-Control-Allow-Origin'), '*');
  assert.equal(sent[0][0], REPORT_API);
  assert.deepEqual(sent[0][1].to, [REPORT_TO]);
  assert.match(sent[0][1].text, /رقم الحديث في العنوان غير صحيح/);
  assert.equal(sent[0][2].Authorization, 'Bearer re_test');
  assert.equal((await handleReport(post(good, '9.9.9.9'), {}, fetcher, 5e6)).status, 503);
  assert.equal((await handleReport(post(good), env, fetcher, 1e6 + 1000)).status, 429);
  assert.equal((await handleReport(post({...good, elapsed:500}, '2.2.2.2'), env, fetcher, 2e6)).status, 400);
  assert.equal((await handleReport(post({...good, description:'قصير'}, '3.3.3.3'), env, fetcher, 2e6)).status, 400);
  assert.equal((await handleReport(post({...good, email:'not-an-email'}, '4.4.4.4'), env, fetcher, 2e6)).status, 400);
  const bot = await handleReport(post({...good, website:'spam'}, '5.5.5.5'), env, fetcher, 2e6);
  assert.equal(bot.status, 200);
  assert.equal(sent.length, 1);
  const failed = await handleReport(post(good, '6.6.6.6'), env, async () => Response.json({name:'validation_error', message:'needs activation'}, {status:403}), 3e6);
  assert.equal(failed.status, 502);
  assert.match((await failed.json()).message, /activation/);
  const routed = await worker.fetch(new Request(origin + '/api/report', {method:'OPTIONS'}), {});
  assert.equal(routed.status, 204);
});

test('the site is public and indexable; downloads stay uncached', async () => {
  const env = {ASSETS:{async fetch() { return new Response('ok'); }}};
  const home = await worker.fetch(new Request(origin + '/'), env);
  assert.equal(home.headers.has('X-Robots-Tag'), false);
  assert.match(home.headers.get('Cache-Control'), /^public/);
  const robots = await worker.fetch(new Request(origin + '/robots.txt'), env);
  assert.match(await robots.text(), /Allow: \/\n/);
  assert.match(await (await worker.fetch(new Request(origin + '/sitemap.xml'), env)).text(), /<loc>https:\/\/zaad-private-preview/);
  const apk = await worker.fetch(new Request(origin + '/downloads/ZAAD-TV.apk'), env);
  assert.equal(apk.headers.get('Cache-Control'), 'no-store');
});


test('public SEO connects the Arabic and English canonical pages', async () => {
  const fixture = '<html lang="ar"><head>\n  <meta name="description" content="old">\n  <title>old</title>\n  <link rel="icon" href="./icon-192.png">\n</head><body>زاد</body></html>';
  const html = prepareArabicPage(fixture, 'google_test-token');
  assert.equal(prepareArabicPage(html, 'google_test-token'), html);
  assert.throws(() => prepareArabicPage(fixture, 'invalid token'), /Invalid Google Search Console/);
  assert.equal((html.match(/name="description"/g) ?? []).length, 1);
  assert.match(html, /<title>زاد \| ZAAD - منصة إسلامية متكاملة مجانية<\/title>/);
  assert.match(html, /name="google-site-verification" content="google_test-token"/);
  assert.match(html, /<body>زاد<\/body>/);
  const get = (path, method) => worker.fetch(new Request(canonicalOrigin + path, {method}), {});
  const english = await get('/en/');
  assert.equal(english.status, 200);
  assert.match(english.headers.get('Content-Type'), /^text\/html/);
  assert.equal(await (await get('/en/', 'HEAD')).text(), '');
  assert.equal((await get('/en')).headers.get('Location'), canonicalOrigin + '/en/');
  const en = await english.text();
  assert.match(en, /<html lang="en" dir="ltr">/);
  const xml = await (await get('/sitemap.xml')).text();
  for (const [page, canonical] of [[html, '/'], [en, '/en/']]) {
    assert.ok(page.includes('rel="canonical" href="' + canonicalOrigin + canonical + '"'));
    for (const [locale, path] of [['ar', '/'], ['en', '/en/'], ['x-default', '/']]) {
      assert.ok(page.includes('hreflang="' + locale + '" href="' + canonicalOrigin + path + '"'));
    }
    const schema = JSON.parse(page.match(/<script type="application\/ld\+json">([^<]+)<\/script>/)[1]);
    assert.equal(schema['@graph'].find(item => item['@type'] === 'Organization').logo, canonicalOrigin + '/icon-512.png');
    assert.ok(xml.includes('<loc>' + canonicalOrigin + canonical + '</loc>'));
  }
});
