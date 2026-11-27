import assert from 'node:assert/strict';
import { devices, webkit } from 'playwright-core';
const url = new URL(process.env.ZAAD_PREVIEW_URL);
assert.match(url.origin, /^https:\/\/zaad-private-preview\.[a-z0-9-]+\.workers\.dev$/);
const landing = await fetch(url, {redirect: 'error'});
assert.equal(landing.status, 200);
assert.equal(landing.headers.has('www-authenticate'), false);

const browser = await webkit.launch();
try {
  const context = await browser.newContext(devices['iPhone 15']);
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
    const asset = await fetch(new URL(path, url), {redirect:'error'});
    assert.equal(asset.status, 200);
  }
  for (const name of ['ZAAD-TV.apk', 'ZAAD-Mobile.apk', 'ZAAD-iOS.ipa']) {
    const response = await context.request.get(new URL('/downloads/' + name, url).href);
    assert.equal(response.status(), 200);
    assert.equal(response.headers()['www-authenticate'], undefined);
    assert.equal(response.headers()['content-disposition'], 'attachment; filename="' + name + '"');
  }
  console.log('PASS: public live preview with direct downloads in mobile WebKit, Quran reader, and accessible PWA assets.');
} finally {
  await browser.close();
}
