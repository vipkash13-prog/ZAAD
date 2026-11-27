import { readFile } from 'node:fs/promises';

export async function buildCorpus(quran, existingEntries) {
  const topics = JSON.parse(await readFile(new URL('../content/batches/quran-topics.json', import.meta.url)));
  const bySurah = new Map(quran.map(surah => [surah.n, surah]));
  const existing = new Set(existingEntries.map(entry => entry.id));
  const cards = topics.map(([section, title, number, start, end = start]) => {
    const surah = bySurah.get(number);
    if (!['prophets', 'companions', 'seerah', 'dhikr', 'qa'].includes(section) ||
        !title?.trim() || !surah || !Number.isInteger(start) || !Number.isInteger(end) ||
        start < 1 || end < start || end > surah.verses.length) {
      throw new Error('Invalid curated Quran range: ' + title);
    }
    const id = `quran-${section}-${number}-${start}-${end}`;
    if (existing.has(id)) throw new Error('Duplicate content ID: ' + id);
    existing.add(id);
    return { id, section, title, passages: surah.verses.slice(start - 1, end),
      url: `https://quran.com/ar/${number}/${start}`,
      reference: `سورة ${surah.arabic} · ${start}${end === start ? '' : '–' + end}` };
  });

  return { cards };
}
