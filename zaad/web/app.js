import { dateIn, dayTimes, formatTime, PRAYER_AR, PRAYER_ORDER, SALAH_ORDER } from '../../lib/prayer-calc.ts';

const entries = ZAAD_ENTRIES;
const sections = [
  ['quran','القرآن الكريم','▱'], ['hadith','الأحاديث النبوية','▤'], ['quiz','المسابقات الدينية','♜'],
  ['qa','الأسئلة والأجوبة','؟'], ['dhikr','الأدعية والأذكار','♧'], ['prophets','قصص الأنبياء','△'],
  ['seerah','السيرة النبوية','◈'], ['more','المزيد','⋯'], ['parents','أدعية للوالدين والمتوفين','♧'],
  ['tafseer','التفسير والمكتبة','▥'], ['zakat','الزكاة','◇'], ['pilgrimage','الحج والعمرة','▣'],
  ['prayer','مواقيت الصلاة والأذان','◷'], ['names','أسماء الله الحسنى','❋'],
];
const cities = {
  riyadh: ['الرياض', 24.7136, 46.6753, 'Asia/Riyadh', 'UmmAlQura'],
  mecca: ['مكة المكرمة', 21.4225, 39.8262, 'Asia/Riyadh', 'UmmAlQura'],
  medina: ['المدينة المنورة', 24.4672, 39.6111, 'Asia/Riyadh', 'UmmAlQura'],
  cairo: ['القاهرة', 30.0444, 31.2357, 'Africa/Cairo', 'Egyptian'],
  dubai: ['دبي', 25.2048, 55.2708, 'Asia/Dubai', 'Dubai'],
};
const $ = (id) => document.getElementById(id);
function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}
function get(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
}
function put(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* Storage may be disabled. */ }
}
const stored = get('zaad-saved', []);
const saved = new Set(Array.isArray(stored) ? stored : []);
let city = get('zaad-city', 'riyadh');
if (!Object.prototype.hasOwnProperty.call(cities, city)) city = 'riyadh';

function sectionLink([id, title, icon], className) {
  const link = element('a', null, className);
  link.href = '#' + id;
  const mark = element('span', icon);
  mark.setAttribute('aria-hidden', 'true');
  link.append(mark, document.createTextNode(title));
  return link;
}
$('nav').append(sectionLink(['home','الرئيسية','⌂']), ...sections.filter(([id]) => id !== 'more').map(item => sectionLink(item)));
$('tiles').append(...sections.map(item => sectionLink(item, 'tile')));

function sourceLink(entry) {
  const link = element('a', entry.reference, 'source');
  link.href = entry.url;
  if (location.hostname !== 'appassets.androidplatform.net' && location.protocol !== 'file:') link.target = '_blank';
  link.rel = 'noopener noreferrer';
  return link;
}
function header(title, icon) {
  const heading = element('h2');
  const mark = element('span', icon);
  mark.setAttribute('aria-hidden', 'true');
  heading.append(mark, document.createTextNode(title));
  return heading;
}
function quoteCard(entry, icon) {
  const card = element('article', null, 'card');
  const paper = element('div', null, 'quote');
  paper.append(element('p', entry.text), sourceLink(entry));
  card.append(header(entry.title, icon), paper);
  return card;
}
function entryCard(entry) {
  const card = element('article', null, 'entry');
  const save = element('button');
  const updateSave = () => {
    save.textContent = saved.has(entry.id) ? 'إزالة من المفضلة' : 'إضافة إلى المفضلة';
    save.setAttribute('aria-pressed', String(saved.has(entry.id)));
  };
  updateSave();
  save.onclick = () => {
    if (saved.has(entry.id)) saved.delete(entry.id);
    else saved.add(entry.id);
    put('zaad-saved', [...saved]);
    updateSave();
    if (location.hash === '#saved') render();
  };
  card.append(element('h3', entry.title), element('p', entry.text), sourceLink(entry), save);
  return card;
}
function updatePrayers(list) {
  const [, lat, lng, timezone, method] = cities[city];
  const now = new Date();
  const times = dayTimes({ lat, lng }, dateIn(timezone, now), method);
  const next = SALAH_ORDER.find(key => times[key] > now);
  list.replaceChildren(...PRAYER_ORDER.map((key) => {
    const item = element('li', null, key === next ? 'next' : '');
    const time = element('time', formatTime(times[key], timezone));
    time.dir = 'ltr';
    if (Number.isFinite(+times[key])) time.dateTime = times[key].toISOString();
    item.append(element('span', PRAYER_AR[key]), time);
    return item;
  }));
}
function prayerCard() {
  const card = element('article', null, 'card');
  const label = element('label', 'المدينة', 'city');
  const select = element('select');
  for (const [id, [name]] of Object.entries(cities)) {
    const option = element('option', name);
    option.value = id;
    select.append(option);
  }
  select.value = city;
  label.append(select);
  const list = element('ul', null, 'prayers');
  select.onchange = () => {
    city = select.value;
    put('zaad-city', city);
    document.querySelectorAll('.city select').forEach(menu => { menu.value = city; });
    document.querySelectorAll('.prayers').forEach(updatePrayers);
  };
  updatePrayers(list);
  card.append(header('مواقيت الصلاة', '◷'), label, list, element('p', 'المواقيت محسوبة حسب المدينة.', 'prayer-note'));
  return card;
}
$('daily').append(...[['praise','♧'],['good','▤'],['ease','▱']].flatMap(([id, icon]) => {
  const entry = entries.find(candidate => candidate.id === id);
  return entry ? [quoteCard(entry, icon)] : [];
}), prayerCard());
setInterval(() => document.querySelectorAll('.prayers').forEach(updatePrayers), 30000);

function quiz() {
  const questions = entries.filter(entry => entry.url.match(/^https:\/\/quran\.com\/\d+\/\d+$/));
  const panel = element('article', null, 'entry');
  const prompt = element('h3', 'ما مرجع هذا النص؟');
  const question = element('p');
  const choices = element('div', null, 'choices');
  const status = element('p');
  status.setAttribute('aria-live', 'polite');
  const next = element('button', 'السؤال التالي');
  let index = 0;
  let score = 0;
  function show(focus) {
    const entry = questions[index];
    if (!entry) {
      prompt.textContent = 'النتيجة';
      question.textContent = score + ' / ' + questions.length;
      choices.replaceChildren();
      status.textContent = '';
      next.textContent = 'إعادة المسابقة';
      next.focus();
      return;
    }
    prompt.textContent = 'ما مرجع هذا النص؟';
    question.textContent = entry.text;
    status.textContent = '';
    next.textContent = 'السؤال التالي';
    next.disabled = true;
    const options = [entry, ...questions.filter(item => item.id !== entry.id).slice(0, 2)];
    options.sort((left, right) => left.reference.localeCompare(right.reference, 'ar'));
    choices.replaceChildren(...options.map(option => {
      const button = element('button', option.reference);
      button.onclick = () => {
        const correct = option.id === entry.id;
        if (correct) score++;
        status.replaceChildren(document.createTextNode(correct ? 'إجابة صحيحة. ' : 'الإجابة الصحيحة: '), sourceLink(entry));
        for (const choice of choices.children) choice.disabled = true;
        next.disabled = false;
        next.focus();
      };
      return button;
    }));
    if (focus) choices.firstElementChild?.focus();
  }
  next.onclick = () => {
    if (index >= questions.length) {
      index = 0;
      score = 0;
    } else index++;
    show(true);
  };
  panel.append(prompt, question, choices, status, next);
  show(false);
  return panel;
}

function normalize(text) {
  return text.replace(/[\p{M}ـ]/gu, '').replace(/[أإآٱ]/gu, 'ا').trim();
}
function render() {
  const route = location.hash.slice(1);
  const isSearch = route.startsWith('search=');
  const page = isSearch ? 'search' : route;
  const section = sections.find(([id]) => id === page);
  const otherTitles = new Map([['search','نتائج البحث'], ['saved','المفضلة'], ['about','حول زاد']]);
  const title = section?.[1] ?? otherTitles.get(page);
  $('home').hidden = Boolean(title);
  $('view').hidden = !title;
  for (const link of $('nav').children) {
    if (link.hash === (section ? '#' + page : '#home')) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  if (!title) return;
  $('view-title').textContent = title;
  const result = $('results');
  if (page === 'prayer') result.replaceChildren(prayerCard(), ...entries.filter(entry => entry.section === 'adhan').map(entryCard));
  else if (page === 'quiz') result.replaceChildren(quiz());
  else if (page === 'about') {
    const license = element('a', 'ترخيص Falah وإشعار حقوق المؤلف', 'source');
    license.href = './LICENSE.txt';
    result.replaceChildren(element('p', 'ZAAD | زاد · v' + ZAAD_VERSION), element('p', 'مجاني وبدون إعلانات.'), license);
  } else {
    let query = '';
    if (isSearch) {
      query = new URLSearchParams(route).get('search') ?? '';
      $('query').value = query;
    }
    const found = entries.filter(entry => {
      if (isSearch) return normalize(query) && normalize(entry.title + ' ' + entry.text + ' ' + entry.reference).includes(normalize(query));
      if (page === 'saved') return saved.has(entry.id);
      if (page === 'qa') return entry.title.endsWith('؟');
      if (page === 'quran') return /^https:\/\/quran\.com\/\d+\/\d+$/.test(entry.url);
      return page === 'more' || entry.section === page;
    });
    result.replaceChildren(...found.map(entryCard));
    if (!found.length) result.append(element('p', isSearch ? 'لم نجد نتائج مطابقة.' :
      page === 'saved' ? 'المفضلة فارغة.' : 'هذا القسم ينتظر نشر مواد موثقة.'));
  }
}
$('search-form').addEventListener('submit', event => {
  event.preventDefault();
  const query = $('query').value.trim();
  if (query) location.hash = new URLSearchParams({ search: query }).toString();
});
window.addEventListener('hashchange', () => {
  render();
  if (!$('view').hidden) $('view-title').focus();
  else window.scrollTo(0, 0);
});
render();

const theme = $('theme');
function setDim(dim) {
  document.body.classList.toggle('dim', dim);
  theme.setAttribute('aria-pressed', String(dim));
  theme.textContent = dim ? '☀ إضاءة أعلى' : '☾ الوضع الليلي';
}
setDim(get('zaad-dim', false));
theme.onclick = () => {
  const dim = theme.getAttribute('aria-pressed') !== 'true';
  setDim(dim);
  put('zaad-dim', dim);
};

document.addEventListener('keydown', event => {
  const direction = { ArrowLeft:[-1,0], ArrowRight:[1,0], ArrowUp:[0,-1], ArrowDown:[0,1] }[event.key];
  if (!direction || event.target.matches?.('input, select, textarea')) return;
  const interactive = [...document.querySelectorAll('a[href]:not(.skip), button:not(:disabled), input, select')]
    .filter(node => node.getClientRects().length);
  if (!interactive.includes(document.activeElement)) {
    interactive[0]?.focus();
    event.preventDefault();
    return;
  }
  const point = node => {
    const rect = node.getBoundingClientRect();
    return [rect.x + rect.width / 2, rect.y + rect.height / 2];
  };
  const [x, y] = point(document.activeElement);
  const [dx, dy] = direction;
  let best = Infinity;
  let candidate;
  for (const node of interactive) {
    const [nx, ny] = point(node);
    const forward = (nx - x) * dx + (ny - y) * dy;
    const lateral = Math.abs((nx - x) * dy - (ny - y) * dx);
    const score = forward + lateral * 3;
    if (forward < 8 || score >= best) continue;
    best = score;
    candidate = node;
  }
  if (candidate) {
    event.preventDefault();
    candidate.focus();
  }
});
if (location.hostname !== 'appassets.androidplatform.net' && 'serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}
