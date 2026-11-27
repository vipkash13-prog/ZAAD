import { readFile } from 'node:fs/promises';

const quizTarget = 2000;
const readingTarget = 1000;
const normalize = text => text.normalize('NFKC').replace(/[\p{M}ـ]/gu, '')
  .replace(/[ٱأإآ]/g, 'ا').replace(/[^\p{L}]/gu, '');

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

  const frequency = new Map();
  const verses = quran.flatMap(surah => surah.verses.map((text, index) => {
    const key = normalize(text);
    frequency.set(key, (frequency.get(key) ?? 0) + 1);
    return { number: surah.n, ayah: index + 1, key };
  }));
  const used = new Set(existingEntries.map(entry => normalize(entry.text)));
  const unique = verses.filter(verse =>
    verse.key.length >= 18 && frequency.get(verse.key) === 1 && !used.has(verse.key));
  if (unique.length < quizTarget + readingTarget) throw new Error('Insufficient unique Quran questions');
  // Spread the sample across the full edition and allocate each reference to one bank.
  const sample = Array.from({ length: quizTarget + readingTarget }, (_, index) =>
    unique[Math.floor(index * unique.length / (quizTarget + readingTarget))]);
  return {
    cards,
    quiz: sample.filter((_, index) => index % 3 !== 2).map(({ number, ayah }) => [number, ayah]),
    reading: sample.filter((_, index) => index % 3 === 2).map(({ number, ayah }) => [number, ayah]),
  };
}
