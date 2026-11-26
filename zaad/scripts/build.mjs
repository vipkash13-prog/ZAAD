import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { build } from 'esbuild';
import { auditedEntries } from './audit.mjs';

const root = new URL('../', import.meta.url);
const load = async (name) => JSON.parse(await readFile(new URL(`content/${name}.json`, root), 'utf8'));
const dist = new URL('dist/', root);
await rm(dist, { recursive: true, force: true });
const entries = auditedEntries(await load('entries'), await load('sources'), await load('reviews'));
const version = JSON.parse(await readFile(new URL('package.json', root), 'utf8')).version;
await mkdir(dist, { recursive: true });
await cp(new URL('web/', root), dist, { recursive: true, filter: (path) => !path.endsWith('/app.js') });
await cp(new URL('../LICENSE', root), new URL('LICENSE.txt', dist));
await cp(new URL('node_modules/adhan/LICENSE', root), new URL('ADHAN-LICENSE.txt', dist));
await build({
  absWorkingDir: new URL(root).pathname,
  entryPoints: ['web/app.js'],
  outfile: new URL('app.js', dist).pathname,
  alias: { adhan: new URL('node_modules/adhan/lib/esm/Adhan.js', root).pathname },
  define: { ZAAD_ENTRIES: JSON.stringify(entries), ZAAD_VERSION: JSON.stringify(version) },
  bundle: true,
  format: 'iife',
  target: ['chrome80', 'safari15'],
  minify: true,
  legalComments: 'eof',
});
const worker = new URL('sw.js', dist);
const hash = createHash('sha256');
for (const name of ['index.html', 'app.js', 'style.css', 'hero.webp', 'icon-192.png', 'icon-512.png', 'manifest.webmanifest']) {
  hash.update(await readFile(new URL(name, dist)));
}
await writeFile(worker, (await readFile(worker, 'utf8')).replace('__VERSION__', version + '-' + hash.digest('hex').slice(0, 16)));
