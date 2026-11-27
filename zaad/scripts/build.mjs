import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { build } from 'esbuild';
import { auditedEntries } from './audit.mjs';
import { loadQuran, quranSource } from './quran.mjs';
import { buildCorpus } from './corpus.mjs';
import { loadTafseer } from './tafseer.mjs';
import { loadContent } from './content.mjs';

const root = new URL('../', import.meta.url);
const load = async (name) => JSON.parse(await readFile(new URL(`content/${name}.json`, root), 'utf8'));
const dist = new URL('dist/', root);
await rm(dist, { recursive: true, force: true });
const entries = auditedEntries(await load('entries'), await load('sources'), await load('reviews'));
const quran = await loadQuran();
for (const entry of entries) {
  const url = new URL(entry.url);
  if (url.hostname !== 'tanzil.net') continue;
  const match = /^#([1-9]\d*):([1-9]\d*)$/.exec(url.hash);
  if (url.pathname !== '/' || url.search || !match ||
      quran[Number(match[1]) - 1]?.verses[Number(match[2]) - 1] !== entry.text) {
    throw new Error('Tanzil entry does not match its pinned verse: ' + entry.id);
  }
}
const corpus = await buildCorpus(quran, entries);
const tafseer = await loadTafseer(quran);
const content = await loadContent();
const reciters = await load('reciters');
if (reciters.some(record => !/^https:\/\/cdn\.mp3quran\.net\/audio\/[a-z0-9-]+\/r\d+\/$/.test(record.url) ||
    record.surahs.length !== 114 || record.surahs.some((number, i) => number !== i + 1))) {
  throw new Error('Unverified or incomplete MP3Quran recitation catalog.');
}
const adhan = await readFile(new URL('web/adhan.mp3', root));
if (createHash('sha256').update(adhan).digest('hex') !== 'd5908fcd0ad6c1390aa9d2cf581af30859e7b7b7e7075c83bba5619ca8b6da9d') {
  throw new Error('Adhan recording does not match the attributed source export.');
}
const tanzilNotice = (await readFile(quranSource, 'utf8')).split('\n').filter(line => line.startsWith('#')).join('\n');
const version = JSON.parse(await readFile(new URL('package.json', root), 'utf8')).version;
await mkdir(dist, { recursive: true });
await cp(new URL('web/', root), dist, { recursive: true, filter: (path) => !/\/(app|quran|city-picker|reading-resources|library|feedback)\.js$/.test(path) });
await cp(new URL('../LICENSE', root), new URL('LICENSE.txt', dist));
await cp(new URL('node_modules/adhan/LICENSE', root), new URL('ADHAN-LICENSE.txt', dist));
await build({
  absWorkingDir: new URL(root).pathname,
  entryPoints: ['web/app.js'],
  outfile: new URL('app.js', dist).pathname,
  alias: { adhan: new URL('node_modules/adhan/lib/esm/Adhan.js', root).pathname },
  define: { ZAAD_ENTRIES: JSON.stringify([...entries, ...corpus.cards]), ZAAD_INDEX: JSON.stringify(content.index), ZAAD_VERSION: JSON.stringify(version), ZAAD_QURAN: JSON.stringify(quran), ZAAD_RECITERS: JSON.stringify(reciters) },
  banner: { js: '/*\n' + tanzilNotice + '\n*/' },
  bundle: true,
  format: 'iife',
  target: ['chrome80', 'safari15'],
  minify: true,
  charset: 'utf8',
  legalComments: 'eof',
});
await mkdir(new URL('data/', dist), { recursive: true });
for (const [name, bytes] of content.files) await writeFile(new URL('data/' + name, dist), bytes);
await writeFile(new URL('tafseer.js', dist), 'window.ZAAD_TAFSEER = ' + JSON.stringify(tafseer) + ';\n');
const worker = new URL('sw.js', dist);
const hash = createHash('sha256');
for (const name of ['index.html', 'app.js', 'style.css', 'hero.webp', 'icon-192.png', 'icon-512.png', 'manifest.webmanifest', 'adhan.mp3', 'DATA-LICENSES.txt', 'tafseer.js']) {
  hash.update(await readFile(new URL(name, dist)));
}
await writeFile(worker, (await readFile(worker, 'utf8')).replace('__VERSION__', version + '-' + hash.digest('hex').slice(0, 16)));
