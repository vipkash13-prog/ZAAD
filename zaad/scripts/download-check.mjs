// Clicks the three download buttons on the live site in a real browser (Chrome or WebKit/Safari)
// and checks each one starts a download in place: no new tab, no navigation, the right file name,
// and bytes identical to the published release asset.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { chromium, webkit } from 'playwright-core';

const [engine, assetsDir, site = 'https://zaad-private-preview.vipkash13.workers.dev/'] = process.argv.slice(2);
const browser = engine === 'webkit'
  ? await webkit.launch()
  : await chromium.launch({ executablePath: process.env.ZAAD_BROWSER || '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
try {
  for (const device of engine === 'webkit'
    ? [{ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1' }]
    : [{ viewport: { width: 1280, height: 800 } }, { viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true, userAgent: 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36' }]) {
    const context = await browser.newContext({ ...device, acceptDownloads: true });
    const page = await context.newPage();
    let popups = 0;
    context.on('page', () => { popups++; });
    await page.goto(site);
    for (const name of ['ZAAD-TV.apk', 'ZAAD-Mobile.apk', 'ZAAD-iOS.ipa']) {
      const link = page.locator(`a[href$="/downloads/${name}"]`);
      assert.equal(await link.count(), 1, name);
      const before = page.url();
      const [download] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), link.click()]);
      assert.equal(download.suggestedFilename(), name);
      const path = await download.path();
      assert.equal(digest(await readFile(path)), digest(await readFile(`${assetsDir}/${name}`)), name + ' bytes');
      assert.equal(page.url(), before, name + ' navigated');
      assert.equal(popups, 0, name + ' opened a tab');
      const head = await context.request.fetch(site + 'downloads/' + name, { method: 'HEAD' });
      assert.equal(head.status(), 200);
      assert.match(head.headers()['content-disposition'], new RegExp(`^attachment; filename="${name.replace('.', '\\.')}"$`));
      assert.equal(head.headers()['content-type'], name.endsWith('.apk') ? 'application/vnd.android.package-archive' : 'application/octet-stream');
      assert.equal(head.headers()['www-authenticate'], undefined);
      assert.equal(head.headers().location, undefined);
      console.log(`PASS ${engine} ${device.isMobile ? 'mobile' : 'desktop'} ${name}: downloaded in place, ${(await readFile(path)).length} bytes match the release`);
    }
    await context.close();
  }
} finally {
  await browser.close();
}
