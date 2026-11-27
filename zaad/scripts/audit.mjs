import { createHash } from 'node:crypto';

const approvedHosts = new Set(['quran.com', 'sunnah.com', 'tanzil.net']);
const normal = (text) => text.normalize('NFC').replace(/\s+/gu, ' ').trim();

export function reviewDigest(entry, source) {
  const evidence = [entry.id, entry.section, entry.title, entry.source, entry.text,
    source.url, source.reference, source.text];
  return createHash('sha256').update(JSON.stringify(evidence)).digest('hex');
}

export function auditedEntries(entries, sources, reviews) {
  const seen = new Set();
  return entries.map((entry) => {
    const { id, section, title, text } = entry;
    if (![id, section, title, text, entry.source].every((value) =>
      typeof value === 'string' && value.trim()) || !/^[a-z0-9-]+$/.test(id) || seen.has(id)) {
      throw new Error(`Invalid or duplicate content entry: ${id}`);
    }
    seen.add(id);
    const source = Object.hasOwn(sources, entry.source) && sources[entry.source];
    const review = Object.hasOwn(reviews, id) && reviews[id];
    if (!source) throw new Error(`Missing source: ${id}`);
    const url = new URL(source.url);
    if (url.protocol !== 'https:' || !approvedHosts.has(url.host) || url.username ||
        url.password || !source.reference?.trim() || !normal(source.text).includes(normal(text))) {
      throw new Error(`Text or source does not match: ${id}`);
    }
    if (!review || !review.reviewer?.trim() || !/^\d{4}-\d{2}-\d{2}$/.test(review.date) ||
        review.digest !== reviewDigest(entry, source)) {
      throw new Error(`Missing or stale content review: ${id}`);
    }
    return { id, section, title, text, url: source.url, reference: source.reference };
  });
}
