import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright-core';

const executablePath = process.env.ZAAD_BROWSER || '/usr/bin/chromium';
const dist = new URL('../dist/', import.meta.url);
const mime = {html:'text/html; charset=utf-8', css:'text/css', js:'text/javascript; charset=utf-8',
  webp:'image/webp', png:'image/png', mp3:'audio/mpeg', webmanifest:'application/manifest+json', txt:'text/plain; charset=utf-8', json:'application/json'};
const server = createServer(async (req, res) => {
  const pathname = new URL(req.url, 'http://localhost').pathname;
  const name = pathname === '/' ? 'index.html' : pathname.slice(1);
  if (!/^(?:data\/)?[a-z0-9.\-]+$/i.test(name)) return res.writeHead(404).end();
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
  assert.equal(await page.locator('.tile').count(), 15);
  for (const tile of await page.locator('.tile').all()) {
    const href = await tile.getAttribute('href');
    await page.goto(base + href);
    await page.locator('#view-title').waitFor();
    await page.waitForFunction(() => !document.querySelector('#results .loading'));
    assert.ok((await page.locator('#results').innerText()).trim(), href);
    assert.doesNotMatch(await page.locator('#results').innerText(), /تعذّر فتح البيانات/, href);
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
  const count = async () => Number((await page.locator('#result-count').innerText()).replace(/[^\d٠-٩]/g, '')
    .replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
  // Quiz: setup, categories, levels, points, results.
  await page.goto(base + '#quiz');
  await page.getByRole('button', {name:'ابدأ المسابقة'}).waitFor();
  assert.ok(await count() >= 2000);
  assert.ok(await page.getByLabel('التصنيف').locator('option').count() >= 10);
  for (const [category, level] of [['', ''], ['sr', ''], ['hd', '3'], ['dk', ''], ['qr', '1']]) {
    await page.getByLabel('التصنيف').selectOption(category);
    await page.getByLabel('المستوى').selectOption(level);
    await page.getByLabel('عدد الأسئلة').selectOption('10');
    await page.getByRole('button', {name:'ابدأ المسابقة'}).click();
    for (let i = 0; i < 10; i++) {
      const meta = await page.locator('.quiz-meta').innerText();
      assert.match(meta, new RegExp('السؤال ' + (i + 1).toLocaleString('ar') + ' من'));
      await page.locator('.answers button').first().click();
      assert.equal(await page.locator('.answers button.right').count(), 1);
      assert.ok(await page.locator('.quiz-card a.source').count() >= 1);
      await page.locator('.quiz-card button.primary').click();
    }
    await page.locator('.quiz-result .score').waitFor();
    assert.match(await page.locator('.quiz-result').innerText(), /النقاط/);
    await page.getByRole('button', {name:'تغيير الإعدادات'}).click();
  }
  // Q&A: 1000+ items, categories, search, explanation and source.
  await page.goto(base + '#qa');
  await page.locator('.qa').first().waitFor();
  assert.ok(await count() >= 1000);
  assert.equal(await page.locator('.qa').count(), 20);
  await page.locator('.qa summary').first().click();
  assert.ok(await page.locator('.qa[open] .answer a.source').count() >= 1);
  await page.getByLabel('التصنيف').selectOption('dk');
  await page.waitForURL(/c=dk/);
  await page.locator('.qa').first().waitFor();
  assert.ok(await count() >= 132);
  await page.locator('#results .filter input').fill('الصباح');
  await page.getByRole('button', {name:'بحث', exact:true}).last().click();
  await page.waitForURL(/q=/);
  assert.ok(await count() >= 1);
  // Hadith: every collection opens, a kitab lists hadiths with sources.
  for (const key of ['bukhari','muslim','abudawud','tirmidhi','nasai','ibnmajah','malik','nawawi','qudsi','dehlawi']) {
    await page.goto(base + '#hadith/' + key + '/0');
    await page.locator('.entry.hadith').first().waitFor().catch(error => { throw new Error(key + ': ' + error.message); });
    assert.ok(await page.locator('.entry.hadith a.source').count() >= 1, key);
  }
  await page.goto(base + '#hadith');
  assert.ok(await count() > 36000);
  // Hisnul Muslim: 132 chapters and a working repetition counter.
  await page.goto(base + '#dhikr');
  await page.locator('#results .row').first().waitFor();
  assert.equal(await page.locator('#results .row').count(), 132);
  await page.goto(base + '#dhikr/27');
  await page.locator('.entry.dhikr').first().waitFor();
  const counter = page.locator('.counter').first();
  const before = await counter.innerText();
  await counter.click();
  assert.notEqual(await counter.innerText(), before);
  // Books: prophets, seerah, shamail, companions — contents, chapter text, paging and search.
  for (const [route, minimum] of [['prophets', 80], ['seerah', 2000], ['shamail', 150], ['companions', 3000]]) {
    await page.goto(base + '#' + route);
    await page.locator('#results .row').first().waitFor();
    assert.ok(await count() >= minimum, route);
    await page.locator('#results .row').nth(2).click();
    await page.locator('.reader-text p').first().waitFor();
    assert.ok((await page.locator('.reader-text').innerText()).length > 80, route);
    assert.ok(await page.locator('#results a.source').count() >= 1);
  }
  await page.goto(base + '#companions');
  await page.locator('#results .filter input').fill('أبو بكر');
  await page.getByRole('button', {name:'بحث', exact:true}).last().click();
  await page.locator('#results .row').first().waitFor();
  await page.goto(base + '#more');
  await page.locator('#results').getByRole('link', {name:'الشمائل المحمدية'}).click();
  await page.locator('#results .row').first().waitFor();
  // Error reports: button on every section, contact page, validation, relay and thank-you message.
  const reports = [];
  await page.route('**/api/report', async route => {
    reports.push(JSON.parse(route.request().postData()));
    await route.fulfill({status:200, contentType:'application/json', body:JSON.stringify({ok:true})});
  });
  await page.goto(base + '#home');
  await page.getByText('زاد — صدقة جارية للجميع، نسأل الله القبول والإخلاص.').first().waitFor();
  for (const route of ['quran', 'hadith/bukhari/0', 'quiz', 'qa', 'dhikr', 'companions', 'zakat']) {
    await page.goto(base + '#' + route);
    assert.equal(await page.locator('#report').isVisible(), true, route);
  }
  await page.goto(base + '#hadith/bukhari/0');
  await page.locator('#report').click();
  await page.locator('.report-form').waitFor();
  assert.equal(await page.getByLabel('القسم').inputValue(), 'الأحاديث النبوية');
  await page.getByRole('button', {name:'إرسال البلاغ'}).click();
  await page.getByText('اكتب وصفًا للخطأ لا يقل عن عشرة أحرف.').waitFor();
  assert.equal(reports.length, 0);
  await page.getByLabel('وصف الخطأ *').fill('اختبار آلي: رقم الحديث في هذا الباب يحتاج مراجعة.');
  await page.getByLabel('مصدر التصحيح (اختياري)').fill('صحيح البخاري، رقم ١');
  await page.getByRole('button', {name:'إرسال البلاغ'}).click();
  await page.getByText('شكرًا لمساهمتك في تصحيح المحتوى، جزاك الله خيرًا').waitFor();
  assert.equal(reports.length, 1);
  assert.equal(reports[0].section, 'الأحاديث النبوية');
  assert.equal(reports[0].place, 'hadith/bukhari/0');
  assert.equal(reports[0].website, '');
  await page.unroute('**/api/report');
  await page.goto(base + '#contact');
  assert.equal(await page.locator('#report').isVisible(), false);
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
  console.log('PASS: 15 tiles; error reports; quiz 5 rounds, Q&A, 10 hadith books, Hisn, 4 books, reader, search, favorites, city, audio, notifications, theme, offline, mobile, 4K keyboard navigation.');
} finally {
  await browser.close();
  server.close();
}
