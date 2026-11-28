import {readFile, writeFile} from 'node:fs/promises';
import {prepareArabicPage} from './seo.mjs';

const home = new URL('./assets/index.html', import.meta.url);
const html = await readFile(home, 'utf8');
await writeFile(home, prepareArabicPage(html, process.env.ZAAD_GOOGLE_SITE_VERIFICATION));
