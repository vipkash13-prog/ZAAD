import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { SURAHS, TOTAL_AYAHS } from '../../lib/quran-meta.ts';

export const quranSource = new URL('../content/tanzil-uthmani.txt', import.meta.url);
export const quranDigest = '6933e133dd56db778c801bf738848454e43648105a151e8d84d86a7cae39ec5f';

export async function loadQuran() {
  const bytes = await readFile(quranSource);
  const digest = createHash('sha256').update(bytes).digest('hex');
  if (digest !== quranDigest) throw new Error('Tanzil source does not match the reviewed original.');
  const rows = bytes.toString('utf8').split(/\r?\n/).filter(line => /^\d+\|/.test(line));
  if (rows.length !== TOTAL_AYAHS) throw new Error('Incomplete Tanzil edition.');
  let index = 0;
  return SURAHS.map(({n, arabic, ayahs}) => ({
    n, arabic,
    verses: Array.from({length: ayahs}, (_, offset) => {
      const prefix = n + '|' + (offset + 1) + '|';
      const row = rows[index++];
      if (!row?.startsWith(prefix) || row.length === prefix.length) {
        throw new Error('Unexpected Tanzil verse: ' + prefix);
      }
      return row.slice(prefix.length);
    }),
  }));
}
