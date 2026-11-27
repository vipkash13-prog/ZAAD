import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { gunzipSync } from 'node:zlib';

export const moyassarEdition = {
  version: '1.0.1',
  publisher: 'مجمع الملك فهد لطباعة المصحف الشريف',
  source: 'https://quranenc.com/ar/browse/arabic_moyassar/',
  api: 'https://quranenc.com/api/v1/translation/sura/arabic_moyassar/',
  digest: '6f42f218d91b12461d229c0ea15ba2512e8e2dd63da5b6aa197fcae9c0f48e03',
};
export async function loadTafseer(quran) {
  const archive = await readFile(new URL('../content/moyassar-v1.0.1.json.gz', import.meta.url));
  if (createHash('sha256').update(archive).digest('hex') !== moyassarEdition.digest) {
    throw new Error('The pinned Moyassar source has changed.');
  }
  const chapters = JSON.parse(gunzipSync(archive));
  if (chapters.length !== quran.length) throw new Error('Incomplete Moyassar edition.');
  quran.forEach(({n, verses}, chapterIndex) => {
    const source = chapters[chapterIndex].result;
    if (source.length !== verses.length) throw new Error('Incomplete Moyassar surah ' + n);
    source.forEach((verse, index) => {
      if (Number(verse.sura) !== n || Number(verse.aya) !== index + 1 ||
          typeof verse.translation !== 'string' || !verse.translation.trim()) {
        throw new Error('Invalid Moyassar verse ' + n + ':' + (index + 1));
      }
    });
  });
  return { edition:moyassarEdition, chapters };
}
