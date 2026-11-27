import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { auditedEntries } from './audit.mjs';

const load = name => JSON.parse(readFileSync(new URL(`../content/${name}.json`, import.meta.url)));
test('source-matched, reviewed entries are published', () => {
  assert.equal(auditedEntries(load('entries'), load('sources'), load('reviews')).length, 28);
});
test('changed or unreviewed content blocks the build', () => {
  const [entry] = load('entries');
  const sources = load('sources');
  const reviews = load('reviews');
  assert.throws(() => auditedEntries([{ ...entry, text: 'نص غير موثق' }], sources, reviews), /match/);
  assert.throws(() => auditedEntries([{ ...entry, title: 'عنوان مختلف' }], sources, reviews), /stale/);
  assert.throws(() => auditedEntries([entry], sources, {}), /review/);
});
