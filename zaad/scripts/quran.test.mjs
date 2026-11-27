import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadQuran } from './quran.mjs';

test('Tanzil source is pinned and has all verses in the expected chapters', async () => {
  const quran = await loadQuran();
  assert.equal(quran.length, 114);
  assert.equal(quran.reduce((total, chapter) => total + chapter.verses.length, 0), 6236);
  assert.equal(quran[0].verses.length, 7);
  assert.equal(quran[113].verses.length, 6);
});
