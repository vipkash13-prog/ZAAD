import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { gunzipSync } from 'node:zlib';

const dir = new URL('../content/generated/', import.meta.url);
const allowedHosts = new Set(['huggingface.co', 'www.hisnmuslim.com', 'sunnah.com', 'tanzil.net', 'quranenc.com', 'github.com']);

async function unpack(name, expected) {
  const raw = gunzipSync(await readFile(new URL(name, dir)));
  if (createHash('sha256').update(raw).digest('hex') !== expected) throw new Error('Generated content changed without regeneration: ' + name);
  return { raw, data: JSON.parse(raw) };
}

function checkSource(source, id) {
  const url = new URL(source?.url);
  if (!source.name?.trim() || url.protocol !== 'https:' || !allowedHosts.has(url.host)) throw new Error('Invalid source: ' + id);
}

/** Loads and validates every generated bank and book; returns files to publish under data/. */
export async function loadContent() {
  const catalog = JSON.parse(await readFile(new URL('catalog.json', dir), 'utf8'));
  const files = new Map();
  const quiz = await unpack('quiz.json.gz', catalog.sha256.quiz);
  const ids = new Set();
  for (const q of quiz.data) {
    if (ids.has(q.id) || !catalog.categories[q.c] || ![1, 2, 3].includes(q.l) || !q.q.trim() ||
        !Array.isArray(q.o) || q.o.length < 2 || new Set(q.o).size !== q.o.length || !(q.a >= 0 && q.a < q.o.length)) {
      throw new Error('Invalid quiz question: ' + q.id);
    }
    if (/^tanzil-verse|^verse-/.test(q.id)) throw new Error('Quran verses are not quiz questions: ' + q.id);
    checkSource(q.s, q.id);
    ids.add(q.id);
  }
  if (quiz.data.length < 2000) throw new Error('Quiz bank below 2000 questions.');
  const qa = await unpack('qa.json.gz', catalog.sha256.qa);
  for (const item of qa.data) {
    if (ids.has(item.id) || !catalog.categories[item.c] || !item.q.trim() || !item.a.length || item.a.some(t => !t.trim())) {
      throw new Error('Invalid Q&A item: ' + item.id);
    }
    checkSource(item.s, item.id);
    ids.add(item.id);
  }
  if (qa.data.length < 1000) throw new Error('Q&A bank below 1000 items.');
  const hisn = await unpack('hisn.json.gz', catalog.sha256.hisn);
  if (hisn.data.length !== 132 || hisn.data.some(c => !c.items.length)) throw new Error('Incomplete Hisnul Muslim.');
  files.set('quiz.json', quiz.raw).set('qa.json', qa.raw).set('hisn.json', hisn.raw);
  for (const book of catalog.hadith) {
    const { raw, data } = await unpack(`hadith/${book.key}.json.gz`, book.sha256);
    const count = data.books.reduce((total, b) => total + b.h.length, 0);
    if (count !== book.count || count < 40) throw new Error('Incomplete hadith collection: ' + book.key);
    files.set(`hadith-${book.key}.json`, raw);
  }
  for (const book of catalog.books) {
    const { raw, data } = await unpack(`books/${book.key}.json.gz`, book.sha256);
    if (data.chapters.length !== book.chapters || data.chapters.some(c => !c.t || !c.p.length)) throw new Error('Incomplete book: ' + book.key);
    checkSource({ name: book.title, url: book.url }, book.key);
    files.set(`book-${book.key}.json`, raw);
  }
  const index = {
    categories: catalog.categories,
    counts: catalog.counts,
    hadith: catalog.hadith.map(({ key, title, author, count, books }) => ({ key, title, author, count, books })),
    books: catalog.books.map(({ key, title, author, chapters, url }) => ({ key, title, author, chapters, url })),
  };
  return { index, files };
}
