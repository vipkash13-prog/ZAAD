import assert from 'node:assert/strict';
import { devices, webkit } from 'playwright-core';
import { previewAuthorization } from './worker.mjs';

const url = new URL(process.env.ZAAD_PREVIEW_URL);
assert.match(url.origin, /^https:\/\/zaad-private-preview\.[a-z0-9-]+\.workers\.dev$/);
const authorization = previewAuthorization(process.env.ZAAD_PREVIEW_PASSWORD);
assert.ok(authorization, 'The preview password was not supplied.');
assert.equal((await fetch(url, {redirect:'error'})).status, 401);

const browser = await webkit.launch();
try {
  const context = await browser.newContext(devices['iPhone 15']);
  await context.route('**/*', async route => {
    const request = route.request();
    if (new URL(request.url()).origin !== url.origin) return route.abort();
    return route.continue({headers:{...request.headers(), authorization}});
  });
  const page = await context.newPage();
  const response = await page.goto(url.href, {waitUntil:'domcontentloaded', timeout:30_000});
  assert.equal(response.status(), 200);
  assert.equal(new URL(page.url()).origin, url.origin);
  await page.locator('#tiles .tile').first().waitFor();
  assert.equal(await page.locator('#tiles .tile').count(), 14);
  await page.locator('#tiles a[href="#quran"]').click();
  await page.getByLabel('اختر سورة').selectOption('114');
  await page.locator('.reader article.entry').first().waitFor();
  assert.equal(await page.locator('.reader article.entry').count(), 6);
  for (const path of ['/sw.js', '/manifest.webmanifest']) {
    const asset = await fetch(new URL(path, url), {headers:{authorization}, redirect:'error'});
    assert.equal(asset.status, 200);
  }
  console.log('PASS: password-gated live preview in mobile WebKit, Quran reader, and accessible PWA assets.');
} finally {
  await browser.close();
}
