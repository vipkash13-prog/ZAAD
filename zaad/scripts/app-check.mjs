import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';

const adb = (...args) => execFileSync('adb', args, {encoding:'utf8'}).trim();
const delay = (ms) => new Promise(resolve => setTimeout(resolve, ms));
// The software-rendered TV emulator on 2-core runners briefly drops offline; retry device commands.
function adbSteady(...args) {
  for (let attempt = 1; ; attempt++) {
    try {
      execFileSync('adb', ['wait-for-device'], {timeout:120000});
      return adb(...args);
    } catch (error) {
      if (attempt === 4) throw error;
      console.log('adb retry', attempt, String(error.message).split('\n')[1] || '');
      execFileSync('sleep', ['10']);
    }
  }
}
const packageId = 'org.zaad.app';
const [baseline, candidate] = process.argv.slice(2);
if (!baseline) throw new Error('Usage: node app-check.mjs <debug APK>');

async function connect() {
  adb('shell','am','start','-W','-n',packageId + '/.MainActivity');
  for (let attempt = 0; attempt < 35; attempt++) {
    try {
      const pid = adb('shell','pidof',packageId).split(' ')[0];
      adb('forward','tcp:9227','localabstract:webview_devtools_remote_' + pid);
      const devices = await (await fetch('http://127.0.0.1:9227/json/list')).json();
      const target = devices.find(page => page.url.includes('appassets.androidplatform.net'));
      if (!target) throw new Error('Page unavailable');
      const socket = new WebSocket(target.webSocketDebuggerUrl);
      await new Promise((resolve, reject) => {
        socket.addEventListener('open', resolve, {once:true});
        socket.addEventListener('error', reject, {once:true});
      });
      let sequence = 0;
      const client = {
        close:() => socket.close(),
        eval: expression => new Promise((resolve, reject) => {
          const id = ++sequence;
          const timeout = setTimeout(() => {
            socket.removeEventListener('message', listener);
            reject(new Error('CDP evaluation timed out: ' + expression));
          }, 12000);
          const listener = event => {
            const result = JSON.parse(event.data);
            if (result.id !== id) return;
            clearTimeout(timeout);
            socket.removeEventListener('message', listener);
            if (result.error || result.result?.exceptionDetails) reject(new Error(JSON.stringify(result)));
            else resolve(result.result.result.value);
          };
          socket.addEventListener('message', listener);
          socket.send(JSON.stringify({id,method:'Runtime.evaluate',params:{expression,returnByValue:true}}));
        }),
      };
      try {
        await client.eval('1');
        return client;
      } catch (error) {
        client.close();
        if (attempt % 5 === 0) console.log(error.message);
      }
    } catch { /* The renderer may still be starting. */ }
    await delay(1500);
  }
  throw new Error('Android TV WebView did not expose its debug target.');
}

async function ready(page, condition) {
  for (let attempt = 0; attempt < 60; attempt++) {
    try {
      if (await page.eval(condition)) return;
    } catch (error) {
      if (attempt === 59) throw error;
      if (!error.message.startsWith('CDP evaluation timed out')) throw error;
    }
    await delay(400);
  }
  throw new Error('WebView condition timed out: ' + condition);
}
// Opens the installed debug app and checks every library section loads its bundled data inside the
// Android WebView itself (not a desktop browser), plus the error-report form.
console.log('Installing', baseline, adbSteady('install', '-r', baseline));
const page = await connect();
const checks = [
  ['home', '#home', 'document.querySelectorAll(".tile").length === 15 && Boolean(document.querySelector("#notice .notice"))'],
  ['quiz', '#quiz', 'Boolean([...document.querySelectorAll("#results button")].find(b => b.textContent === "ابدأ المسابقة"))'],
  ['qa', '#qa', 'document.querySelectorAll(".qa").length === 20'],
  ['hadith', '#hadith/bukhari/0', 'document.querySelectorAll(".entry.hadith").length > 0'],
  ['muslim', '#hadith/muslim/0', 'document.querySelectorAll(".entry.hadith").length > 0'],
  ['dhikr', '#dhikr', 'document.querySelectorAll("#results .row").length === 132'],
  ['prophets', '#prophets/0', 'document.querySelectorAll(".reader-text p").length > 0'],
  ['seerah', '#seerah/0', 'document.querySelectorAll(".reader-text p").length > 0'],
  ['shamail', '#shamail', 'document.querySelectorAll("#results .row").length > 0'],
  ['companions', '#companions/0', 'document.querySelectorAll(".reader-text p").length > 0'],
  ['quran', '#quran/1', 'document.querySelectorAll(".reader article.entry").length === 7'],
  ['contact', '#contact/hadith', 'Boolean(document.querySelector(".report-form textarea"))'],
];
try {
  for (const [name, hash, condition] of checks) {
    await page.eval('location.hash = ' + JSON.stringify(hash));
    await ready(page, '!document.querySelector("#results .loading") && (' + condition + ')');
    const failed = await page.eval('/تعذّر فتح البيانات/.test(document.body.innerText)');
    assert.equal(failed, false, name);
    console.log('PASS in-app', name);
  }
  // Start a quiz round and answer one question inside the app.
  await page.eval('location.hash = "#quiz"');
  await ready(page, 'Boolean(document.querySelector(".quiz-setup"))');
  await page.eval('document.querySelector(".quiz-setup button.primary").click()');
  await ready(page, 'document.querySelectorAll(".answers button").length >= 2');
  await page.eval('document.querySelector(".answers button").click()');
  await ready(page, 'document.querySelectorAll(".answers button.right").length === 1');
  console.log('PASS in-app quiz round');
} finally { page.close(); }
