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
if (!baseline || !candidate) throw new Error('Usage: node tv-check.mjs <alpha.1 APK> <alpha.2 APK>');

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
assert.match(adb('shell','pm','list','features'), /android.software.leanback/);
// The TV image's launcher keeps raising a first-run dialog over other apps; mark setup complete
// and disable only that dialog (root on the emulator) so the emulated DPAD reaches ZAAD.
try { console.log('adb root →', execFileSync('adb', ['root'], {encoding:'utf8'}).trim()); execFileSync('sleep', ['5']); } catch { console.log('adb root unavailable'); }
for (const command of [['settings','put','secure','tv_user_setup_complete','1'], ['settings','put','global','device_provisioned','1'],
  ['settings','put','secure','user_setup_complete','1'], ['pm','disable','com.google.android.tvlauncher/.dialog.ShowDialogsActivity']]) {
  try { console.log(command.join(' '), '→', adbSteady('shell', ...command)); } catch (error) { console.log(command.join(' '), 'failed:', error.message.split('\n')[1]); }
}
console.log('Installing alpha.1 TV build:', adbSteady('install', baseline));
let savedBefore;
let page = await connect();
try {
  await ready(page, 'document.querySelectorAll(".tile").length === 14');
  console.log('alpha.1 home rendered');
  await page.eval('location.hash = "#quran/94"');
  await ready(page, 'Boolean(document.querySelector("#results article button"))');
  await page.eval('document.querySelector("#results article button").click()');
  savedBefore = await page.eval('JSON.parse(localStorage.getItem("zaad-saved"))');
  assert.equal(savedBefore.length, 1);
  await delay(7500); // WebView batches its Local Storage database writes.
} finally { page.close(); }
console.log('Installing alpha.2 with adb install -r:', adbSteady('install','-r',candidate));
assert.match(adb('shell','dumpsys','package',packageId), /versionCode=1000005\b/);
page = await connect();
try {
  await ready(page, 'document.body.classList.contains("tv") && document.querySelectorAll(".tile").length === 15');
  console.log('alpha.2 TV home rendered');
  assert.deepEqual(await page.eval('JSON.parse(localStorage.getItem("zaad-saved"))'), savedBefore);
  // The TV image's launcher can raise a first-run dialog over the app; bring ZAAD to the front
  // so the DPAD key events reach it, and confirm it holds the window focus.
  for (let attempt = 0; attempt < 10; attempt++) {
    adbSteady('shell','am','start','-W','-n',packageId + '/.MainActivity');
    await delay(2000);
    if (/mCurrentFocus=.*org\.zaad\.app/.test(adbSteady('shell','dumpsys','window'))) break;
    if (attempt === 9) throw new Error('ZAAD did not take window focus on the TV emulator.');
  }
  await ready(page, 'document.visibilityState === "visible"');
  await page.eval('document.activeElement.blur()');
  adbSteady('shell','input','keyevent','KEYCODE_DPAD_RIGHT');
  await ready(page, 'document.activeElement.classList.contains("tile")');
  const first = await page.eval('document.activeElement.hash');
  adbSteady('shell','input','keyevent','KEYCODE_DPAD_LEFT');
  await ready(page, 'document.activeElement.classList.contains("tile") && document.activeElement.hash !== ' + JSON.stringify(first));
  const target = await page.eval('document.activeElement.hash');
  assert.equal(await page.eval('getComputedStyle(document.activeElement).outlineStyle'), 'solid');
  adbSteady('shell','input','keyevent','KEYCODE_DPAD_CENTER');
  await ready(page, 'location.hash === ' + JSON.stringify(target));
  console.log('PASS Android TV emulator: hardware DPAD events, visible focus, update -r, retained favorites.');
} finally { page.close(); }
