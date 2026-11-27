import { loadTafseer, recitationUrl, reciters } from './reading-resources.js';
import { surahs, verseEntry, verseFromId, findVerses } from './quran.js';
import { knownCities, getPlace, findCities, nearby } from './city-picker.js';
import { dateIn, dayTimes, formatTime, PRAYER_AR, PRAYER_ORDER, SALAH_ORDER } from '../../lib/prayer-calc.ts';

const entries = ZAAD_ENTRIES;
const companions = ['companions', 'الصحابة', '◈'];
const readingEntries = ZAAD_READING.map(([number, ayah]) => {
  const surah = surahs[number - 1];
  const entry = verseEntry(surah, ayah - 1);
  return { ...entry, id: 'reading-' + entry.id, section: 'reading',
    title: `ما معنى الآية ${ayah.toLocaleString('ar')} من سورة ${surah.arabic}؟` };
});
const sections = [
  ['quran','القرآن الكريم','▱'], ['hadith','الأحاديث النبوية','▤'], ['quiz','المسابقات الدينية','♜'],
  ['qa','الأسئلة والأجوبة','؟'], ['dhikr','الأدعية والأذكار','♧'], ['prophets','قصص الأنبياء','△'],
  ['seerah','السيرة النبوية','◈'], ['more','المزيد','⋯'], ['parents','أدعية للوالدين والمتوفين','♧'],
  ['tafseer','التفسير والمكتبة','▥'], ['zakat','الزكاة','◇'], ['pilgrimage','الحج والعمرة','▣'],
  ['prayer','مواقيت الصلاة والأذان','◷'], ['names','أسماء الله الحسنى','❋'],
];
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
if (!getPlace(city) && city !== 'location') city = 'riyadh';
let gpsPlace = get('zaad-location', null);
if (city === 'location' && !gpsPlace) city = 'riyadh';
const currentPlace = () => city === 'location' ? gpsPlace : getPlace(city);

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
    if (location.hash === '#saved') { render(); $('view-title').focus(); }
  };
  card.append(element('h3', entry.title),
    ...(entry.passages ?? [entry.text]).map(text => element('p', text)),
    sourceLink(entry), save);
  if (entry.id.startsWith('verse-') || entry.section === 'reading') {
    card.append(tafseerDetail(entry.section === 'reading' ? { id: entry.id.slice(8) } : entry));
  }

  return card;
}
function updatePrayers(list) {
  const [, lat, lng, timezone, method] = currentPlace();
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
  const options = Object.entries(knownCities);
  if (!knownCities[city]) options.unshift([city, currentPlace()]);
  for (const [id, [name]] of options) {
    const option = element('option', name);
    option.value = id;
    select.append(option);
  }
  select.value = city;
  label.append(select);
  const list = element('ul', null, 'prayers');
  select.onchange = () => {
    chooseCity(select.value);
  };
  updatePrayers(list);
  card.append(header('مواقيت الصلاة', '◷'), label, list, element('p', 'المواقيت محسوبة حسب المدينة.', 'prayer-note'));
  return card;
}
const todayCards = $('daily');
todayCards.append(...[['praise','♧'],['good','▤'],['ease','▱']].flatMap(([id, icon]) => {
  const entry = entries.find(candidate => candidate.id === id);
  return entry ? [quoteCard(entry, icon)] : [];
}), prayerCard());
setInterval(() => document.querySelectorAll('.prayers').forEach(updatePrayers), 30000);

function chooseCity(id) {
  city = id;
  put('zaad-city', city);
  for (const menu of document.querySelectorAll('.city select')) {
    if (!Array.from(menu.options).some(option => option.value === city)) {
      const option = element('option', currentPlace()[0]);
      option.value = city;
      menu.prepend(option);
    }
    menu.value = city;
  }
  document.querySelectorAll('.prayers').forEach(updatePrayers);
  scheduleReminders();
}

function cityPicker() {
  const card = element('article', null, 'entry');
  const label = element('label', 'ابحث عن مدينة');
  const search = element('input');
  search.type = 'search';
  search.autocomplete = 'off';
  label.append(search);
  const options = element('div', null, 'choices');
  const status = element('p');
  status.setAttribute('role', 'status');
  const gps = element('button', 'استخدام موقعي');
  search.oninput = () => {
    const found = findCities(search.value, normalize);
    options.replaceChildren(...found.map(([id, arabic,, , , , country]) => {
      const button = element('button', arabic + ' · ' + country);
      button.onclick = () => {
        chooseCity(id);
        status.textContent = 'المدينة المختارة: ' + currentPlace()[0];
      };
      return button;
    }));
    status.textContent = search.value.trim() && !found.length ? 'لا توجد مدينة مطابقة.' : '';
  };
  gps.onclick = () => {
    if (!navigator.geolocation) {
      status.textContent = 'خدمة الموقع غير متاحة. ابحث عن مدينتك.';
      return;
    }
    status.textContent = 'جارٍ تحديد الموقع…';
    navigator.geolocation.getCurrentPosition(({coords}) => {
      const approximate = nearby(coords.latitude, coords.longitude);
      gpsPlace = ['موقعي · ' + approximate[0], coords.latitude, coords.longitude,
        Intl.DateTimeFormat().resolvedOptions().timeZone || approximate[3], approximate[4]];
      put('zaad-location', gpsPlace);
      chooseCity('location');
      status.textContent = 'تُحسب المواقيت بإحداثيات موقعك والمنطقة الزمنية للجهاز.';
    }, () => { status.textContent = 'تعذّر تحديد الموقع. ابحث عن مدينتك.'; }, {timeout: 12000});
  };
  card.append(label, gps, options, status);
  return card;
}

function tafseerDetail(entry) {
  const detail = element('details', null, 'tafseer');
  detail.append(element('summary', 'التفسير الميسر'));
  detail.addEventListener('toggle', async () => {
    if (!detail.open || detail.childElementCount > 1) return;
    const box = element('div', 'جارٍ فتح التفسير…');
    detail.append(box);
    try {
      const [, surah, verse] = entry.id.split('-');
      const { edition, chapters } = await loadTafseer();
      const record = chapters[Number(surah) - 1].result[Number(verse) - 1];
      box.replaceChildren(element('p', record.translation));
      if (record.footnotes) box.append(element('p', record.footnotes, 'footnote'));
      box.append(sourceLink({reference:edition.publisher + ' · إصدار ' + edition.version + ' · QuranEnc', url:edition.source}));
    } catch {
      box.textContent = 'تعذّر تحميل التفسير. افتحه بعد الاتصال أو استخدم رابط المصدر.';
      detail.addEventListener('toggle', () => { if (!detail.open) box.remove(); }, { once:true });
    }
  });
  return detail;
}

function recitation(surah) {
  const section = element('div', null, 'entry recitation');
  const heading = element('h3', 'تلاوة السورة · حفص عن عاصم');
  const select = element('select');
  select.setAttribute('aria-label', 'اختر القارئ');
  for (const record of reciters) {
    const option = element('option', record.name);
    option.value = record.url;
    select.append(option);
  }
  const audio = element('audio');
  audio.controls = true;
  audio.preload = 'none';
  audio.setAttribute('aria-label','مشغل تلاوة السورة');
  const status = element('p','التلاوة من MP3Quran وتتطلب اتصالًا.');
  status.setAttribute('role','status');
  audio.onerror = () => { status.textContent = 'تعذّر الوصول إلى التسجيل. تحقق من الاتصال.'; };
  const update = () => {
    audio.src = recitationUrl(select.value, surah.n);
    status.textContent = 'التلاوة من MP3Quran وتتطلب اتصالًا.';
  };
  select.onchange = update;
  update();
  section.append(heading, select, audio, status,
    sourceLink({reference:'مصدر التلاوة · MP3Quran',url:'https://www.mp3quran.net/ar'}));
  return section;
}

function quranReader(route, mode = 'quran') {
  const wrap = element('div', null, 'reader');
  const select = element('select');
  select.setAttribute('aria-label', 'اختر سورة');
  const blank = element('option', 'اختر سورة من المصحف');
  blank.value = '';
  select.append(blank);
  for (const surah of surahs) {
    const option = element('option', surah.n.toLocaleString('ar') + ' · ' + surah.arabic);
    option.value = String(surah.n);
    select.append(option);
  }
  const [, number, ayah] = /^(?:quran|tafseer)(?:\/(\d+)(?:\/(\d+))?)?$/.exec(route) || [];
  const source = sourceLink({reference:'النص العثماني · مشروع تنزيل', url:'https://tanzil.net/docs/text_license'});
  wrap.append(select, source);
  select.onchange = () => { location.hash = mode + (select.value ? '/' + select.value : ''); };
  const surah = surahs[Number(number) - 1];
  if (!surah) return wrap;
  select.value = String(surah.n);
  if (mode === 'quran') wrap.append(recitation(surah));
  const first = Math.max(1, Math.min(Number(ayah) || 1, surah.verses.length));
  const start = Math.floor((first - 1) / 24) * 24;
  const end = Math.min(start + 24, surah.verses.length);
  const pager = () => {
    const nav = element('nav', null, 'choices');
    nav.setAttribute('aria-label','صفحات السورة');
    if (start) nav.append(sectionLink([mode + '/' + surah.n + '/' + (start - 23),'الآيات السابقة','‹']));
    nav.append(element('span', (start + 1).toLocaleString('ar') + '–' + end.toLocaleString('ar')));
    if (end < surah.verses.length) nav.append(sectionLink([mode + '/' + surah.n + '/' + (end + 1),'الآيات التالية','›']));
    return nav;
  };
  const verses = surah.verses.slice(start, end).map((_, index) => {
    const card = entryCard(verseEntry(surah, start + index));
    if (mode === 'tafseer') card.querySelector('details').open = true;
    return card;
  });
  wrap.append(pager(), ...verses, pager());
  return wrap;
}

function quiz() {
  const groups = [
    entries.filter(entry => /^https:\/\/(?:quran\.com\/\d+\/\d+|tanzil\.net\/#\d+:\d+)$/.test(entry.url)),
    entries.filter(entry => new URL(entry.url).hostname === 'sunnah.com'),
  ].map(group => [...new Map(group.map(entry => [entry.reference, entry])).values()])
    .filter(group => group.length >= 3);
  const sourceQuestions = groups.flatMap(group => group.map((entry, position) => ({
    entry,
    options: [entry, group[(position + 1) % group.length], group[(position + 2) % group.length]]
      .sort((left, right) => left.reference.localeCompare(right.reference, 'ar')),
  })));
  const panel = element('article', null, 'entry');
  const selector = element('select');
  const batchSize = 20;
  const names = new Intl.NumberFormat('ar');
  for (let first = 0; first < ZAAD_QUIZ.length; first += batchSize) {
    const option = element('option', `القرآن · ${names.format(first + 1)}–${names.format(first + batchSize)}`);
    option.value = String(first);
    selector.append(option);
  }
  const sourceOption = element('option', 'مراجع البطاقات والأحاديث');
  sourceOption.value = 'sources';
  selector.append(sourceOption);
  const label = element('label', 'جولة المسابقة ');
  label.append(selector);
  const prompt = element('h3', 'في أي سورة وردت هذه الآية؟');
  const question = element('p');
  const choices = element('div', null, 'choices');
  const status = element('p');
  status.setAttribute('aria-live', 'polite');
  const next = element('button', 'السؤال التالي');
  let index = 0;
  let score = 0;
  const round = () => {
    if (selector.value === 'sources') return sourceQuestions;
    const first = Number(selector.value);
    return ZAAD_QUIZ.slice(first, first + batchSize).map(([number, ayah], offset) => {
      const surah = surahs[number - 1];
      const entry = verseEntry(surah, ayah - 1);
      entry.reference = `سورة ${surah.arabic} · ${names.format(ayah)}`;
      const options = [0, 1 + (first + offset) % 112, 113].map(step => {
        const option = surahs[(number - 1 + step) % surahs.length];
        return { id: option.n, reference: option.arabic };
      }).sort((a, b) => a.reference.localeCompare(b.reference, 'ar'));
      return { entry, options, answer: number };
    });
  };
  let questions = round();
  selector.onchange = () => {
    questions = round();
    index = 0;
    score = 0;
    show(false);
  };
  function show(focus) {
    const current = questions[index];
    if (!current) {
      prompt.textContent = 'النتيجة';
      question.textContent = score + ' / ' + questions.length;
      choices.replaceChildren();
      status.textContent = '';
      next.textContent = 'إعادة المسابقة';
      next.focus();
      return;
    }
    const { entry, options, answer = entry.id } = current;
    prompt.textContent = selector.value === 'sources' ? 'ما مرجع هذا النص؟' : 'في أي سورة وردت هذه الآية؟';
    question.textContent = entry.text;
    status.textContent = '';
    next.textContent = 'السؤال التالي';
    next.disabled = true;
    choices.replaceChildren(...options.map(option => {
      const button = element('button', option.reference);
      button.onclick = () => {
        const correct = option.id === answer;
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
  panel.append(label, prompt, question, choices, status, next);
  show(false);
  return panel;
}

function normalize(text) {
  return text.replace(/[\p{M}ـ]/gu, '').replace(/[أإآٱ]/gu, 'ا').trim();
}
function render() {
  const route = location.hash.slice(1);
  const isSearch = route.startsWith('search=');
  const page = isSearch ? 'search' : route.split('/')[0];
  const section = [...sections, companions].find(([id]) => id === page);
  const otherTitles = new Map([['search','نتائج البحث'], ['saved','المفضلة'], ['about','حول زاد'], ['reading','أسئلة قراءة القرآن']]);
  const title = section?.[1] ?? otherTitles.get(page);
  document.body.classList.toggle('inner-page', Boolean(title));
  $('home').hidden = Boolean(title);
  $('view').hidden = !title;
  for (const link of $('nav').children) {
    if (link.hash === (section ? '#' + page : '#home')) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  if (!title) return;
  $('view-title').textContent = title;
  const count = $('result-count');
  count.textContent = '';
  const showCount = (number, label) => {
    count.textContent = new Intl.NumberFormat('ar').format(number) + ' ' + label;
  };
  const verseCount = surahs.reduce((total, surah) => total + surah.verses.length, 0);
  const result = $('results');
  if (page === 'quran') showCount(verseCount, 'آية في ' + surahs.length.toLocaleString('ar') + ' سورة');
  if (page === 'tafseer') showCount(verseCount, 'آية مفسّرة');
  if (page === 'prayer') showCount(PRAYER_ORDER.length, 'مواقيت يومية');
  if (page === 'quiz') showCount(ZAAD_QUIZ.length, 'سؤال قرآني في بنك المسابقات');
  if (page === 'prayer') result.replaceChildren(prayerCard(), cityPicker(), reminderPanel(), ...entries.filter(entry => entry.section === 'adhan').map(entryCard));
  else if (page === 'quran') result.replaceChildren(quranReader(route));
  else if (page === 'tafseer') result.replaceChildren(quranReader(route, 'tafseer'),
    ...entries.filter(entry => entry.section === 'tafseer').map(entryCard));
  else if (page === 'quiz') result.replaceChildren(quiz());
  else if (page === 'about') {
    const license = element('a', 'ترخيص Falah وإشعار حقوق المؤلف', 'source');
    license.href = './LICENSE.txt';
    const data = element('a', 'تراخيص القرآن والبيانات والصوت', 'source');
    data.href = './DATA-LICENSES.txt';
    result.replaceChildren(element('p', 'ZAAD | زاد · v' + ZAAD_VERSION), element('p', 'مجاني وبدون إعلانات.'), license, element('br'), data);
  } else {
    const search = new URLSearchParams(route);
    let query = '';
    if (isSearch) {
      query = search.get('search') ?? '';
      $('query').value = query;
    }
    const pool = isSearch || ['qa', 'reading', 'saved'].includes(page) ? [...entries, ...readingEntries] : entries;
    const found = pool.filter(entry => {
      if (isSearch) return normalize(query) && normalize([entry.title, ...(entry.passages ?? [entry.text]), entry.reference].join(' ')).includes(normalize(query));
      if (page === 'saved') return saved.has(entry.id);
      if (page === 'qa') return ['qa', 'reading'].includes(entry.section) || entry.title.endsWith('؟');
      return page === 'more' || entry.section === page;
    });
    if (isSearch) found.push(...findVerses(query, normalize, verseCount));
    showCount(found.length, isSearch ? 'نتيجة' : 'مادة');
    if (page === 'saved') found.push(...[...saved].map(verseFromId).filter(Boolean));
    const linkedSections = [];
    if (page === 'more') linkedSections.push(sectionLink(companions));
    if (page === 'qa') linkedSections.push(sectionLink(['reading', 'أسئلة قراءة القرآن', '▱']));
    const size = 30;
    const lastPage = Math.max(1, Math.ceil(found.length / size));
    const requested = isSearch ? search.get('page') : route.split('/')[1];
    const pageNumber = Math.min(lastPage, Math.max(1, Math.trunc(Number(requested)) || 1));
    const pageRoute = number => {
      if (!isSearch) return `${page}/${number}`;
      return new URLSearchParams({ search: query, page: number }).toString();
    };
    const first = (pageNumber - 1) * size;
    result.replaceChildren(...linkedSections, ...found.slice(first, first + size).map(entryCard));
    if (lastPage > 1) {
      const pager = element('nav', null, 'choices');
      pager.setAttribute('aria-label', 'صفحات النتائج');
      if (pageNumber > 1) pager.append(sectionLink([pageRoute(pageNumber - 1), 'الصفحة السابقة', '‹']));
      pager.append(element('span', `${pageNumber} / ${lastPage}`));
      if (pageNumber < lastPage) pager.append(sectionLink([pageRoute(pageNumber + 1), 'الصفحة التالية', '›']));
      result.append(pager);
    }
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
  const interactive = [...document.querySelectorAll('a[href]:not(.skip), button:not(:disabled), input, select, summary, audio[controls]')]
    .filter(node => node.getClientRects().length);
  if (!interactive.includes(document.activeElement)) {
    const initial = $('view').hidden ? $('tiles').firstElementChild : $('results').querySelector('a, button, select, input');
    (initial || interactive[0])?.focus();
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
    candidate.focus({preventScroll:true});
    candidate.scrollIntoView({block:'nearest', inline:'nearest'});
  }
});
if (location.hostname !== 'appassets.androidplatform.net' && 'serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}

const adhan = new Audio('./adhan.mp3');
adhan.preload = 'none';
let reminders = get('zaad-reminders', false);
let timer;
function prayerEvents() {
  const now = Date.now();
  const [, lat, lng, timezone, method] = currentPlace();
  const date = dateIn(timezone, new Date(now));
  const events = [];
  for (let offset = 0; offset < 7; offset++) {
    const day = new Date(date.getFullYear(), date.getMonth(), date.getDate() + offset);
    const times = dayTimes({ lat, lng }, day, method);
    for (const prayer of SALAH_ORDER) {
      if (+times[prayer] > now) events.push({ at: +times[prayer], label: PRAYER_AR[prayer] });
    }
  }
  return events;
}

function scheduleReminders() {
  clearTimeout(timer);
  const events = reminders ? prayerEvents() : [];
  if (window.ZaadNative) {
    window.ZaadNative.schedule(JSON.stringify(events));
    return;
  }
  if (!events.length) return;
  const next = events[0];
  timer = setTimeout(async () => {
    if (Date.now() - next.at < 120000) {
      if ('Notification' in window && Notification.permission === 'granted') {
        try {
          const reg = await navigator.serviceWorker?.getRegistration();
          if (reg) await reg.showNotification('مواقيت الصلاة · زاد', {body: next.label, icon: './icon-192.png'});
          else new Notification('مواقيت الصلاة · زاد', {body: next.label});
        } catch { /* Browser notification support varies by platform. */ }
      }
      adhan.currentTime = 0;
      adhan.play().catch(() => {});
    }
    scheduleReminders();
  }, next.at - Date.now());
}

function reminderPanel() {
  const card = element('article', null, 'entry');
  const listen = element('button', 'استمع إلى الأذان');
  const toggle = element('button');
  const status = element('p');
  status.setAttribute('role', 'status');
  const update = () => {
    toggle.textContent = reminders ? 'إيقاف التنبيهات' : 'تفعيل تنبيهات الصلاة';
    toggle.setAttribute('aria-pressed', String(reminders));
  };
  listen.onclick = async () => {
    if (!adhan.paused) {
      adhan.pause();
      listen.textContent = 'استمع إلى الأذان';
      return;
    }
    try {
      adhan.onended = () => { listen.textContent = 'استمع إلى الأذان'; };
      await adhan.play();
      listen.textContent = 'إيقاف الصوت';
    } catch { status.textContent = 'تعذّر تشغيل التسجيل.'; }
  };
  toggle.onclick = async () => {
    reminders = !reminders;
    put('zaad-reminders', reminders);
    update();
    if (reminders && window.ZaadNative) window.ZaadNative.requestNotifications();
    if (reminders && !window.ZaadNative && 'Notification' in window) {
      try { await Notification.requestPermission(); } catch { /* Audio remains available. */ }
    }
    scheduleReminders();
    status.textContent = reminders ? 'تم تفعيل جدول التنبيهات.' : 'تم إيقاف التنبيهات.';
  };
  update();
  const note = window.ZaadNative
    ? 'تُجدول التنبيهات للأيام السبعة المقبلة عند فتح التطبيق. قد يؤخرها نظام Android.'
    : 'التنبيهات والصوت يتطلبان بقاء الصفحة مفتوحة وإذن المتصفح عند توفره.';
  card.append(element('h3', 'الأذان والتنبيهات'), listen, toggle, element('p', note), status,
    sourceLink({reference:'تسجيل Andrewler · CC BY-SA 4.0',url:'https://commons.wikimedia.org/wiki/File:Azan.ogg'}));
  return card;
}

render();
scheduleReminders();
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') {
    document.querySelectorAll('.prayers').forEach(updatePrayers);
    scheduleReminders();
  }
});
