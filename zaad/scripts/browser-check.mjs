import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright-core';

const executablePath = process.env.ZAAD_BROWSER || '/usr/bin/chromium';
const dist = new URL('../dist/', import.meta.url);
const mime = {html:'text/html; charset=utf-8', css:'text/css', js:'text/javascript; charset=utf-8',
  webp:'image/webp', png:'image/png', mp3:'audio/mpeg', webmanifest:'application/manifest+json', txt:'text/plain; charset=utf-8'};
const server = createServer(async (req, res) => {
  const pathname = new URL(req.url, 'http://localhost').pathname;
  const name = pathname === '/' ? 'index.html' : pathname.slice(1);
  if (!/^[a-z0-9.\-]+$/i.test(name)) return res.writeHead(404).end();
  try {
    const bytes = await readFile(new URL(name, dist));
    res.writeHead(200, {'Content-Type':mime[name.split('.').at(-1)] || 'application/octet-stream'}).end(bytes);
  } catch { res.writeHead(404).end(); }
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const browser = await chromium.launch({executablePath, args:['--no-sandbox']});
const base = 'http://127.0.0.1:' + server.address().port + '/';
try {
  const context = await browser.newContext({viewport:{width:1280,height:853}});
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(base);
  await page.locator('.tile').first().waitFor();
  assert.equal(await page.locator('.tile').count(), 14);
  for (const tile of await page.locator('.tile').all()) {
    const href = await tile.getAttribute('href');
    await page.goto(base + href);
    await page.locator('#view-title').waitFor();
    assert.ok((await page.locator('#results').innerText()).trim(), href);
  }
  await page.goto(base + '#quran');
  await page.getByLabel('اختر سورة').selectOption('2');
  await page.waitForURL('**/#quran/2');
  assert.equal(await page.locator('.reader article.entry').count(), 24);
  assert.equal(await page.getByLabel('اختر القارئ').locator('option').count(), 3);
  assert.match(await page.locator('.recitation audio').getAttribute('src'), /002\.mp3$/);
  await page.locator('.tafseer summary').first().click();
  await page.getByText(/مجمع الملك فهد.*1.0.1/).first().waitFor();
  await page.getByRole('link',{name:'الآيات التالية'}).first().click();
  await page.waitForURL('**/#quran/2/25');
  await page.getByRole('button',{name:'إضافة إلى المفضلة'}).first().click();
  await page.getByRole('link',{name:'المفضلة',exact:true}).last().click();
  await page.waitForURL('**/#saved');
  await page.getByRole('heading', {name:'المفضلة'}).waitFor();
  assert.equal(await page.locator('#results .entry').count(), 1);
  await page.reload();
  assert.equal(await page.locator('#results .entry').count(), 1);
  await page.getByRole('button',{name:'إزالة من المفضلة'}).click();
  await page.getByText('المفضلة فارغة.').waitFor();
  await page.locator('#query').fill('٢:٢٥٥');
  await page.getByRole('button',{name:'بحث',exact:true}).click();
  await page.locator('#results .entry').filter({hasText:'ٱلْقَيُّومُ'}).waitFor();
  await page.goto(base + '#quiz');
  await page.locator('#results .choices button').first().click();
  await page.getByRole('button',{name:'السؤال التالي'}).click();
  assert.match(await page.locator('#result-count').innerText(), /(?:٢٬٠٠٠|2,000)/);
  const rounds = page.getByLabel('جولة المسابقة');
  assert.equal(await rounds.locator('option').count(), 101);
  await rounds.selectOption('1980');
  assert.equal(await page.locator('#results .choices button').count(), 3);
  await page.goto(base + '#qa');
  await page.getByRole('link', {name:'أسئلة قراءة القرآن'}).click();
  await page.getByRole('heading', {name:'أسئلة قراءة القرآن'}).waitFor();
  assert.equal(await page.locator('#results .entry').count(), 30);
  assert.match(await page.locator('#result-count').innerText(), /(?:١٬٠٠٠|1,000)/);
  await page.locator('.tafseer summary').first().click();
  await page.getByText(/مجمع الملك فهد.*1.0.1/).first().waitFor();
  await page.getByRole('link', {name:'الصفحة التالية'}).click();
  await page.waitForURL('**/#reading/2');
  const readingTitles = await page.evaluate(async () => {
    const titles = [];
    for (let number = 1; number <= 34; number++) {
      const rendered = new Promise(resolve => window.addEventListener('hashchange', resolve, { once: true }));
      location.hash = 'reading/' + number;
      await rendered;
      titles.push(...Array.from(document.querySelectorAll('#results .entry h3'), heading => heading.textContent));
    }
    return titles;
  });
  assert.equal(readingTitles.length, 1000);
  assert.equal(new Set(readingTitles).size, 1000);
  await page.goto(base + '#more');
  await page.locator('#results').getByRole('link', {name:'الصحابة'}).click();
  await page.getByRole('heading', {name:'الصحابة'}).waitFor();
  assert.equal(await page.locator('#results .entry').count(), 5);
  await page.goto(base + '#prayer');
  await page.getByLabel('ابحث عن مدينة').fill('Jeddah');
  await page.locator('#results .choices button').first().click();
  await page.getByText(/المدينة المختارة: .*SA/).waitFor();
  assert.equal(await page.locator('#results .prayers time').count(), 6);
  await page.getByRole('button',{name:'استمع إلى الأذان'}).click();
  await page.getByRole('button',{name:'إيقاف الصوت'}).click();
  await page.getByRole('button',{name:'تفعيل تنبيهات الصلاة'}).click();
  await page.getByRole('button',{name:'إيقاف التنبيهات'}).click();
  await page.locator('#theme').click();
  assert.equal(await page.locator('#theme').getAttribute('aria-pressed'), 'true');

  await page.goto(base + '#home');
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await page.reload();
  await page.waitForFunction(() => navigator.serviceWorker.controller);
  await context.setOffline(true);
  await page.reload();
  await page.locator('.tile').first().waitFor();
  await page.locator('.tile').first().click();
  await page.getByLabel('اختر سورة').selectOption('114');
  await page.locator('.reader article.entry').first().waitFor();
  assert.equal(await page.locator('.reader article.entry').count(), 6);
  await page.locator('.tafseer summary').first().click();
  await page.getByText(/مجمع الملك فهد.*1.0.1/).first().waitFor();
  await context.setOffline(false);

  await page.goto(base + '#home');
  await page.setViewportSize({width:3840,height:2160});
  await page.evaluate(() => document.body.classList.add('tv'));
  await page.locator('.tile').first().focus();
  await page.keyboard.press('ArrowLeft');
  assert.equal(await page.locator(':focus').getAttribute('href'), '#hadith');
  await page.keyboard.press('Enter');
  await page.waitForURL('**/#hadith');
  await page.setViewportSize({width:390,height:844});
  await page.goto(base + '#home');
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  assert.deepEqual(errors, []);
  console.log('PASS: 14 tiles; reader, search, favorites, quiz, city, audio, notifications, theme, offline, mobile, 4K keyboard navigation.');
} finally {
  await browser.close();
  server.close();
}
