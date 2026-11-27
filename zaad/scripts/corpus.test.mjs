import assert from 'node:assert/strict';
import { test } from 'node:test';
import { gunzipSync } from 'node:zlib';
import { readFile } from 'node:fs/promises';
import { buildCorpus } from './corpus.mjs';
import { loadContent } from './content.mjs';
import { loadQuran } from './quran.mjs';

const generated = async name => JSON.parse(gunzipSync(await readFile(new URL('../content/generated/' + name, import.meta.url))));
const norm = text => text.normalize('NFKC').replace(/[\p{M}ـ]/gu, '').replace(/[ٱأإآ]/g, 'ا').replace(/[^\p{L}]/gu, '');

test('curated Quran topic cards match the pinned text', async () => {
  const quran = await loadQuran();
  const { cards } = await buildCorpus(quran, []);
  for (const section of ['prophets', 'companions', 'seerah', 'dhikr', 'qa']) {
    assert.ok(cards.some(card => card.section === section));
  }
  for (const card of cards) {
    const [, , number, start, end] = /^quran-([a-z]+)-([0-9]+)-([0-9]+)-([0-9]+)$/.exec(card.id) ?? [];
    assert.deepEqual(card.passages, quran[Number(number) - 1].verses.slice(Number(start) - 1, Number(end)));
  }
});

test('the quiz bank has 2000+ sourced, non-verse questions with one keyed answer', async () => {
  const { index } = await loadContent();
  const quiz = await generated('quiz.json.gz');
  const quran = await loadQuran();
  const verses = new Set(quran.flatMap(s => s.verses.map(norm)).filter(v => v.length > 20));
  assert.ok(quiz.length >= 2000);
  assert.equal(new Set(quiz.map(q => norm(q.q))).size, quiz.length);
  for (const q of quiz) {
    assert.ok(index.categories[q.c] && [1, 2, 3].includes(q.l));
    assert.ok(q.a >= 0 && q.a < q.o.length && new Set(q.o).size === q.o.length);
    // A question must not be a bare Quran verse (the previous bank was).
    assert.ok(!verses.has(norm(q.q)), q.id);
  }
  const bySource = prefix => quiz.filter(q => q.id.startsWith(prefix)).length;
  assert.ok(bySource('mmlu-') > 500 && bySource('tz-') > 500 && bySource('hisn-') > 150 && bySource('kitab-') > 0);
  assert.ok(new Set(quiz.map(q => q.c)).size >= 9);
});

test('the Q&A bank has 1000+ answers with an explanation and a source', async () => {
  const qa = await generated('qa.json.gz');
  assert.ok(qa.length >= 1000);
  for (const item of qa) {
    assert.ok(item.q.endsWith('؟') && item.a.length && item.x && item.s.url.startsWith('https://'));
  }
});

test('hadith, adhkar and books are complete', async () => {
  const { index, files } = await loadContent();
  const hadith = Object.fromEntries(index.hadith.map(h => [h.key, h.count]));
  assert.ok(hadith.bukhari > 7000 && hadith.muslim > 7000 && hadith.abudawud > 5000 && hadith.tirmidhi > 3900);
  assert.ok(hadith.nasai > 5600 && hadith.ibnmajah > 4300 && hadith.malik > 1800 && hadith.nawawi >= 40 && hadith.qudsi >= 40);
  assert.deepEqual(index.books.map(b => b.key).sort(), ['companions', 'prophets', 'seerah', 'shamail']);
  assert.ok(index.books.find(b => b.key === 'companions').chapters > 3000);
  assert.ok(files.has('hisn.json'));
});
