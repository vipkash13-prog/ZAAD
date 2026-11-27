// Lazy-loaded libraries: hadith collections, Hisnul Muslim, books, quiz and Q&A banks.
export const index = ZAAD_INDEX;
const cache = new Map();
const nf = new Intl.NumberFormat('ar');
const external = () => location.hostname !== 'appassets.androidplatform.net' && location.protocol !== 'file:';

export function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text != null && text !== '') node.textContent = text;
  if (className) node.className = className;
  return node;
}
function link(text, href, className) {
  const a = element('a', text, className);
  a.href = href;
  return a;
}
function source(name, url) {
  const a = link(name, url, 'source');
  if (external()) a.target = '_blank';
  a.rel = 'noopener noreferrer';
  return a;
}
function read(name) {
  // The iPhone app runs from a file URL, where XMLHttpRequest is the dependable way to read bundled files.
  if (location.protocol === 'file:') {
    return new Promise((resolve, reject) => {
      const request = new XMLHttpRequest();
      request.open('GET', './data/' + name);
      request.responseType = 'text';
      request.onload = () => {
        try { resolve(JSON.parse(request.responseText)); } catch (error) { reject(error); }
      };
      request.onerror = () => reject(new Error('read ' + name));
      request.send();
    });
  }
  return fetch('./data/' + name).then(r => {
    if (!r.ok) throw new Error('HTTP ' + r.status + ' ' + name);
    return r.json();
  });
}
function load(name) {
  if (!cache.has(name)) {
    cache.set(name, read(name).catch(error => {
      cache.delete(name);
      throw error;
    }));
  }
  return cache.get(name);
}
function store(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
}
function save(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage may be disabled */ }
}
function pager(base, page, last) {
  const nav = element('nav', null, 'choices pager');
  nav.setAttribute('aria-label', 'الصفحات');
  if (page > 1) nav.append(link('‹ السابق', '#' + base + '/' + (page - 1)));
  nav.append(element('span', nf.format(page) + ' / ' + nf.format(last)));
  if (page < last) nav.append(link('التالي ›', '#' + base + '/' + (page + 1)));
  return nav;
}
function slice(list, page, size) {
  const last = Math.max(1, Math.ceil(list.length / size));
  const current = Math.min(last, Math.max(1, page || 1));
  return { items: list.slice((current - 1) * size, current * size), current, last };
}
function searchBox(label, value, onSearch) {
  const form = element('form', null, 'filter');
  form.setAttribute('role', 'search');
  const input = element('input');
  input.type = 'search';
  input.value = value;
  input.setAttribute('aria-label', label);
  input.placeholder = label;
  form.append(input, element('button', 'بحث'));
  form.onsubmit = event => { event.preventDefault(); onSearch(input.value.trim()); };
  return form;
}
export const normalize = text => text.replace(/[ً-ٰٟۖ-ۭـ]/g, '')
  .replace(/[ٱأإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه');
async function guarded(target, build) {
  const status = element('p', 'جارٍ التحميل…', 'loading');
  target.replaceChildren(status);
  try {
    target.replaceChildren(...await build());
  } catch (error) {
    status.textContent = 'تعذّر فتح البيانات. أعد المحاولة.';
    const detail = element('small', String(error && error.message || error).slice(0, 160), 'error-detail');
    detail.dir = 'ltr';
    const retry = element('button', 'إعادة المحاولة');
    retry.onclick = () => guarded(target, build);
    target.append(detail, retry);
  }
}
const SUNNAH = { bukhari: 'bukhari', muslim: 'muslim', abudawud: 'abudawud', tirmidhi: 'tirmidhi', nasai: 'nasai', ibnmajah: 'ibnmajah', nawawi: 'nawawi40', qudsi: 'qudsi40' };
const DATASET = 'https://github.com/fawazahmed0/hadith-api/tree/df57907be35291c91ad6a6691180e22ca9920784/editions/ara-';

// ---------- Hadith ----------
export function hadithView(target, parts, count) {
  const [key, bookIndex, page] = parts;
  if (!key) {
    count(index.hadith.reduce((t, h) => t + h.count, 0), 'حديثًا في ' + nf.format(index.hadith.length) + ' كتب');
    target.replaceChildren(...index.hadith.map(h => {
      const card = link('', '#hadith/' + h.key, 'tile book');
      card.append(element('strong', h.title), element('small', (h.author ? h.author + ' · ' : '') + nf.format(h.count) + ' حديث'));
      return card;
    }));
    return;
  }
  guarded(target, async () => {
    const data = await load('hadith-' + key + '.json');
    if (bookIndex == null) {
      count(data.books.length, 'كتابًا في ' + data.title);
      return [element('h3', data.title + (data.author ? ' · ' + data.author : '')),
        ...data.books.map((b, i) => link(b.t + ' (' + nf.format(b.h.length) + ')', '#hadith/' + key + '/' + i, 'row'))];
    }
    const book = data.books[Number(bookIndex)];
    if (!book) return [element('p', 'الكتاب غير موجود.')];
    const { items, current, last } = slice(book.h, Number(page), 25);
    count(book.h.length, 'حديثًا في ' + book.t);
    const base = 'hadith/' + key + '/' + bookIndex;
    return [link('‹ ' + data.title, '#hadith/' + key, 'back'), element('h3', book.t), pager(base, current, last),
      ...items.map(([num, text, grades]) => {
        const card = element('article', null, 'entry hadith');
        card.append(element('h4', data.title + ' · ' + nf.format(Number(num.split('.')[0])) + (num.includes('.') ? '/' + num.split('.')[1] : '')),
          element('p', text));
        if (grades.length) card.append(element('p', 'الحكم: ' + grades.join(' · '), 'grade'));
        const slug = SUNNAH[key];
        card.append(slug ? source('المصدر · sunnah.com', 'https://sunnah.com/' + slug + ':' + num.split('.')[0])
          : source('المصدر · hadith-api', DATASET + key));
        return card;
      }), pager(base, current, last)];
  });
}

// ---------- Hisnul Muslim ----------
export function hisnView(target, parts, count) {
  guarded(target, async () => {
    const chapters = await load('hisn.json');
    const [id] = parts;
    if (!id || id.startsWith('q=')) {
      const query = id ? decodeURIComponent(id.slice(2)) : '';
      const found = chapters.filter(c => !query || normalize(c.title).includes(normalize(query)));
      count(found.length, 'بابًا من حصن المسلم');
      return [searchBox('ابحث في أبواب الأذكار', query, q => { location.hash = 'dhikr' + (q ? '/q=' + encodeURIComponent(q) : ''); }),
        ...found.map(c => link(c.title + ' (' + nf.format(c.items.length) + ')', '#dhikr/' + c.id, 'row'))];
    }
    const chapter = chapters.find(c => String(c.id) === id);
    if (!chapter) return [element('p', 'الباب غير موجود.')];
    count(chapter.items.length, 'ذكرًا');
    return [link('‹ أبواب حصن المسلم', '#dhikr', 'back'), element('h3', chapter.title),
      ...chapter.items.map(item => {
        const card = element('article', null, 'entry dhikr');
        card.append(element('p', item.t));
        if (item.r > 1) {
          let left = item.r;
          const counter = element('button', 'التكرار: ' + nf.format(left), 'counter');
          counter.onclick = () => {
            left = left > 1 ? left - 1 : item.r;
            counter.textContent = left === item.r ? 'التكرار: ' + nf.format(left) : 'المتبقي: ' + nf.format(left);
          };
          card.append(counter);
        }
        return card;
      }), source('حصن المسلم · سعيد بن علي بن وهف القحطاني', 'https://www.hisnmuslim.com/i/ar/' + chapter.id)];
  });
}

// ---------- Books (OpenITI) ----------
export function bookView(target, route, key, parts, count) {
  const meta = index.books.find(b => b.key === key);
  guarded(target, async () => {
    const book = await load('book-' + key + '.json');
    const [chapter, page] = parts;
    const head = [element('h3', book.title + ' · ' + book.author)];
    if (chapter == null || chapter.startsWith('q=')) {
      const query = chapter ? decodeURIComponent(chapter.slice(2)) : '';
      const list = book.chapters.map((c, i) => [c, i]).filter(([c]) => !query || normalize(c.t).includes(normalize(query)));
      const { items, current, last } = slice(list, Number(parts[1]) || Number(page) || 1, 60);
      count(list.length, 'فصلًا');
      const base = route + (query ? '/q=' + encodeURIComponent(query) : '/q=');
      return [...head, searchBox('ابحث في عناوين الكتاب', query, q => { location.hash = route + (q ? '/q=' + encodeURIComponent(q) : ''); }),
        ...items.map(([c, i]) => link(c.t, '#' + route + '/' + i, 'row')),
        ...(last > 1 ? [pager(base, current, last)] : []),
        source('النص من مدونة OpenITI · CC BY-NC-SA 4.0', meta.url)];
    }
    const index_ = Number(chapter);
    const current = book.chapters[index_];
    if (!current) return [element('p', 'الفصل غير موجود.')];
    const { items, current: p, last } = slice(current.p, Number(page), 40);
    count(current.p.length, 'فقرة');
    const nav = element('nav', null, 'choices');
    if (index_ > 0) nav.append(link('‹ الفصل السابق', '#' + route + '/' + (index_ - 1)));
    nav.append(link('الفهرس', '#' + route));
    if (index_ < book.chapters.length - 1) nav.append(link('الفصل التالي ›', '#' + route + '/' + (index_ + 1)));
    const body = element('article', null, 'entry reader-text');
    body.append(element('h4', current.t), ...items.map(t => element('p', t)));
    return [...head, nav, ...(last > 1 ? [pager(route + '/' + index_, p, last)] : []), body,
      ...(last > 1 ? [pager(route + '/' + index_, p, last)] : []), nav.cloneNode(true),
      source('النص من مدونة OpenITI · CC BY-NC-SA 4.0', meta.url)];
  });
}

// ---------- Q&A ----------
export function qaView(target, parts, count) {
  guarded(target, async () => {
    const all = await load('qa.json');
    const params = new URLSearchParams(parts.join('/'));
    const cat = params.get('c') || '';
    const query = params.get('q') || '';
    const page = Number(params.get('p')) || 1;
    const found = all.filter(item => (!cat || item.c === cat) &&
      (!query || normalize(item.q + ' ' + item.a.join(' ')).includes(normalize(query))));
    const { items, current, last } = slice(found, page, 20);
    count(found.length, 'سؤالًا وجوابًا');
    const go = (c, q, p = 1) => { location.hash = 'qa/' + new URLSearchParams({ c, q, p }).toString(); };
    const select = element('select');
    select.setAttribute('aria-label', 'التصنيف');
    const counts = {};
    for (const item of all) counts[item.c] = (counts[item.c] || 0) + 1;
    select.append(new Option('كل التصنيفات (' + nf.format(all.length) + ')', ''));
    for (const [c, label] of Object.entries(index.categories)) if (counts[c]) select.append(new Option(label + ' (' + nf.format(counts[c]) + ')', c));
    select.value = cat;
    select.onchange = () => go(select.value, query);
    const nav = element('nav', null, 'choices pager');
    if (current > 1) { const b = element('button', '‹ السابق'); b.onclick = () => go(cat, query, current - 1); nav.append(b); }
    nav.append(element('span', nf.format(current) + ' / ' + nf.format(last)));
    if (current < last) { const b = element('button', 'التالي ›'); b.onclick = () => go(cat, query, current + 1); nav.append(b); }
    return [select, searchBox('ابحث في الأسئلة والأجوبة', query, q => go(cat, q)),
      ...items.map(item => {
        const card = element('details', null, 'entry qa');
        card.append(element('summary', item.q));
        const answer = element('div', null, 'answer');
        answer.append(...item.a.map(t => element('p', t)), element('p', item.x, 'note'), source(item.s.name, item.s.url));
        if (item.v) answer.append(source('النص القرآني · مشروع تنزيل', item.v));
        card.append(answer);
        return card;
      }), nav,
      element('p', 'الأجوبة منقولة بنصها من مصادرها المذكورة، وليست فتاوى جديدة.', 'note')];
  });
}

// ---------- Quiz ----------
const POINTS = { 1: 10, 2: 20, 3: 30 };
const LEVELS = { 1: 'سهل', 2: 'متوسط', 3: 'صعب' };
function shuffle(list) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
export function quizView(target, count) {
  guarded(target, async () => {
    const bank = await load('quiz.json');
    count(bank.length, 'سؤالًا في بنك المسابقات');
    const panel = element('div', null, 'quiz');
    const settings = store('zaad-quiz-settings', { c: '', l: '', n: 10 });
    const setup = () => {
      const form = element('form', null, 'entry quiz-setup');
      const field = (label, control) => { const l = element('label', label); l.append(control); return l; };
      const cat = element('select');
      const counts = {};
      for (const q of bank) counts[q.c] = (counts[q.c] || 0) + 1;
      cat.append(new Option('كل التصنيفات', ''));
      for (const [c, label] of Object.entries(index.categories)) if (counts[c]) cat.append(new Option(label + ' (' + nf.format(counts[c]) + ')', c));
      const level = element('select');
      level.append(new Option('كل المستويات', ''), ...Object.entries(LEVELS).map(([v, t]) => new Option(t + ' · ' + nf.format(POINTS[v]) + ' نقطة', v)));
      const size = element('select');
      size.append(...[10, 20, 30, 50].map(n => new Option(nf.format(n) + ' أسئلة', n)));
      cat.value = settings.c; level.value = settings.l; size.value = String(settings.n);
      const best = store('zaad-quiz-best', 0);
      const start = element('button', 'ابدأ المسابقة', 'primary');
      form.append(element('h3', 'إعداد المسابقة'), field('التصنيف ', cat), field('المستوى ', level), field('عدد الأسئلة ', size), start,
        element('p', 'تُختار الأسئلة عشوائيًا في كل جولة. أفضل نتيجة لك: ' + nf.format(best) + ' نقطة.', 'note'));
      form.onsubmit = event => {
        event.preventDefault();
        Object.assign(settings, { c: cat.value, l: level.value, n: Number(size.value) });
        save('zaad-quiz-settings', settings);
        play();
      };
      panel.replaceChildren(form);
      cat.focus();
    };
    const play = () => {
      const pool = bank.filter(q => (!settings.c || q.c === settings.c) && (!settings.l || String(q.l) === settings.l));
      const round = shuffle(pool).slice(0, settings.n);
      if (!round.length) { panel.replaceChildren(element('p', 'لا توجد أسئلة بهذه الإعدادات.')); return; }
      let i = 0, correct = 0, points = 0;
      const wrong = [];
      const show = () => {
        const q = round[i];
        const box = element('article', null, 'entry quiz-card');
        const meta = element('p', 'السؤال ' + nf.format(i + 1) + ' من ' + nf.format(round.length) + ' · ' + index.categories[q.c] +
          ' · ' + LEVELS[q.l] + ' · النقاط: ' + nf.format(points), 'quiz-meta');
        const [prompt, ...rest] = q.q.split('\n');
        const choices = element('div', null, 'choices answers');
        const status = element('p');
        status.setAttribute('aria-live', 'polite');
        const next = element('button', i + 1 < round.length ? 'السؤال التالي' : 'عرض النتيجة', 'primary');
        next.hidden = true;
        const answer = q.o[q.a];
        choices.append(...shuffle(q.o).map(option => {
          const button = element('button', option);
          button.onclick = () => {
            const ok = option === answer;
            if (ok) { correct++; points += POINTS[q.l]; } else wrong.push(q);
            for (const b of choices.children) {
              b.disabled = true;
              if (b.textContent === answer) b.classList.add('right');
            }
            if (!ok) button.classList.add('wrong');
            status.replaceChildren(element('strong', ok ? 'إجابة صحيحة ✓ ' : 'الإجابة الصحيحة: ' + answer + ' '), source(q.s.name, q.s.url));
            next.hidden = false;
            next.focus();
          };
          return button;
        }));
        next.onclick = () => { i++; if (i < round.length) show(); else result(); };
        box.append(meta, element('h3', prompt), ...rest.map(t => element('p', t, 'quote-text')), choices, status, next);
        panel.replaceChildren(box);
        choices.firstElementChild.focus();
      };
      const result = () => {
        const best = Math.max(store('zaad-quiz-best', 0), points);
        save('zaad-quiz-best', best);
        const box = element('article', null, 'entry quiz-result');
        const percent = Math.round(correct / round.length * 100);
        box.append(element('h3', 'النتيجة'), element('p', nf.format(correct) + ' / ' + nf.format(round.length) + ' (' + nf.format(percent) + '٪)', 'score'),
          element('p', 'النقاط: ' + nf.format(points) + ' · أفضل نتيجة: ' + nf.format(best)));
        const again = element('button', 'جولة جديدة بالإعدادات نفسها', 'primary');
        again.onclick = play;
        const change = element('button', 'تغيير الإعدادات');
        change.onclick = setup;
        box.append(again, change);
        if (wrong.length) {
          const review = element('details', null, 'review');
          review.append(element('summary', 'مراجعة الأخطاء (' + nf.format(wrong.length) + ')'),
            ...wrong.map(q => { const p = element('p', q.q.split('\n')[0] + ' ← ' + q.o[q.a] + ' '); p.append(source(q.s.name, q.s.url)); return p; }));
          box.append(review);
        }
        panel.replaceChildren(box);
        again.focus();
      };
      show();
    };
    setup();
    return [panel, element('p', 'مصادر البنك: ArabicMMLU (أسئلة مراجعة)، بيانات مشروع تنزيل، حصن المسلم، صحيح البخاري ومسلم. لا تُحتسب الآيات القرآنية أسئلة.', 'note')];
  });
}
