export const surahs = ZAAD_QURAN;

export function verseEntry(surah, index) {
  const ayah = index + 1;
  return {
    id: 'verse-' + surah.n + '-' + ayah,
    title: surah.arabic + ' · ' + ayah.toLocaleString('ar'),
    text: surah.verses[index],
    url: 'https://quran.com/ar/' + surah.n + '/' + ayah,
    reference: 'التفسير والتلاوة على Quran.com',
  };
}

export function verseFromId(id) {
  const match = /^verse-(\d+)-(\d+)$/.exec(id);
  if (!match) return;
  const surah = surahs[Number(match[1]) - 1];
  const index = Number(match[2]) - 1;
  if (surah?.verses[index]) return verseEntry(surah, index);
}

export function findVerses(query, normalize, limit = 30) {
  const term = normalize(query);
  if (!term) return [];
  const results = [];
  const key = /^([0-9]{1,3}):([0-9]{1,3})$/.exec(term.replace(/[٠-٩]/g, digit => '٠١٢٣٤٥٦٧٨٩'.indexOf(digit)));
  if (key) {
    const entry = verseFromId('verse-' + key[1] + '-' + key[2]);
    return entry ? [entry] : [];
  }
  for (const surah of surahs) {
    for (const [index, text] of surah.verses.entries()) {
      if (!normalize(text).includes(term)) continue;
      results.push(verseEntry(surah, index));
      if (results.length >= limit) return results;
    }
  }
  return results;
}
