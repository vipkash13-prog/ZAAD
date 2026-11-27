import rows from '../content/cities.json';
import { methodForCountry } from '../../lib/prayer-calc.ts';

const cities = new Map(rows.map(row => [row[0], row]));
export const knownCities = {
  riyadh: ['الرياض', 24.7136, 46.6753, 'Asia/Riyadh', 'UmmAlQura'],
  mecca: ['مكة المكرمة', 21.4225, 39.8262, 'Asia/Riyadh', 'UmmAlQura'],
  medina: ['المدينة المنورة', 24.4672, 39.6111, 'Asia/Riyadh', 'UmmAlQura'],
  cairo: ['القاهرة', 30.0444, 31.2357, 'Africa/Cairo', 'Egyptian'],
  dubai: ['دبي', 25.2048, 55.2708, 'Asia/Dubai', 'Dubai'],
};
export function getPlace(id) {
  if (Object.prototype.hasOwnProperty.call(knownCities, id)) return knownCities[id];
  const row = cities.get(id);
  return row && [row[1] + ' · ' + row[6], row[3], row[4], row[5], methodForCountry(row[6])];
}
export function findCities(term, normalize) {
  const query = normalize(term).toLowerCase();
  if (!query) return [];
  return rows.filter(([, arabic, english]) =>
    normalize(arabic).toLowerCase().includes(query) || normalize(english).toLowerCase().includes(query)
  ).slice(0, 12);
}
export function nearby(lat, lng) {
  const longitudeWeight = Math.cos(lat * Math.PI / 180);
  let nearest = rows[0];
  let best = Infinity;
  for (const row of rows) {
    const lon = ((row[4] - lng + 540) % 360) - 180;
    const distance = (row[3] - lat) ** 2 + (lon * longitudeWeight) ** 2;
    if (distance >= best) continue;
    nearest = row;
    best = distance;
  }
  return getPlace(nearest[0]);
}
