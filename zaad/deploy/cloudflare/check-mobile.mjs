import assert from 'node:assert/strict';
import { devices, webkit } from 'playwright-core';

const url = new URL(process.env.ZAAD_PREVIEW_URL);
assert.match(url.origin, /^https:\/\/zaad-private-preview\.[a-z0-9-]+\.workers\.dev$/);
const password = process.env.ZAAD_PREVIEW_PASSWORD?.replace(/[\r\n]+$/, '');
assert.ok(password, 'The preview password was not supplied.');

const browser = await webkit.launch();
try {
  const context = await browser.newContext({
    ...devices['iPhone 15'],
    httpCredentials: { username: 'zaad', password, origin: url.origin },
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
  await page.waitForFunction(async () =>
    (await navigator.serviceWorker.getRegistration())?.active?.state === 'activated',
    undefined, {timeout:45_000}
  );
  console.log('PASS: signed-in WebKit with iPhone settings, Quran reader, active PWA worker.');
} finally {
  await browser.close();
}
