import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildCorpus } from './corpus.mjs';
import { loadQuran } from './quran.mjs';

test('offline question banks use disjoint pinned Quran verses without repeated text', async () => {
  const quran = await loadQuran();
  const { quiz, reading, cards } = await buildCorpus(quran, []);
  assert.equal(quiz.length, 2000);
  assert.equal(reading.length, 1000);
  const references = [...quiz, ...reading];
  assert.equal(new Set(references.map(pair => pair.join(':'))).size, references.length);
  const texts = references.map(([number, ayah]) => quran[number - 1].verses[ayah - 1]);
  assert.ok(texts.every(Boolean));
  assert.equal(new Set(texts).size, references.length);
  for (const section of ['prophets', 'companions', 'seerah', 'dhikr', 'qa']) {
    assert.ok(cards.some(card => card.section === section));
  }
  for (const card of cards) {
    const [, , number, start, end] = /^quran-([a-z]+)-([0-9]+)-([0-9]+)-([0-9]+)$/.exec(card.id) ?? [];
    assert.deepEqual(card.passages, quran[Number(number) - 1].verses.slice(Number(start) - 1, Number(end)));
  }
});
