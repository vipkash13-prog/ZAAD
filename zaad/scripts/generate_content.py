"""Generate ZAAD's question banks and books from pinned upstream snapshots.

Usage: python3 -I generate_content.py RAW_DIR OUT_DIR

RAW_DIR is zaad/sources/raw from the zaad-sources branch (see sources/MANIFEST.tsv
there). Nothing here writes religious text of its own: every text is copied from
an upstream file, and every generated question is derived mechanically from a
structured upstream fact, or is an ArabicMMLU exam item listed in
content/review/arabicmmlu-reviewed.tsv.
"""
import csv
import glob
import gzip
import hashlib
import json
import re
import sys
import xml.etree.ElementTree as ET
from pathlib import Path

RAW = Path(sys.argv[1])
OUT = Path(sys.argv[2])
ROOT = Path(__file__).resolve().parents[1]
REPO = ROOT.parent
CATS = {'aq': 'العقيدة', 'fq': 'الفقه والعبادات', 'sr': 'السيرة النبوية', 'nb': 'قصص الأنبياء',
        'sh': 'الصحابة', 'hd': 'الحديث الشريف', 'qr': 'القرآن وعلومه', 'ak': 'الأخلاق والآداب',
        'tr': 'التاريخ الإسلامي', 'dk': 'الأذكار والأدعية'}
AR_DIGITS = str.maketrans('0123456789', '٠١٢٣٤٥٦٧٨٩')


def ar(n):
    return str(n).translate(AR_DIGITS)


def norm(text):
    text = re.sub(r'[ً-ٰٟۖ-ۭـ]', '', text)
    text = re.sub('[ٱأإآ]', 'ا', text).replace('ى', 'ي').replace('ة', 'ه')
    return re.sub(r'[^ء-ي]', '', text)


def write(name, data):
    path = OUT / name
    path.parent.mkdir(parents=True, exist_ok=True)
    raw = json.dumps(data, ensure_ascii=False, separators=(',', ':')).encode()
    with open(path, 'wb') as handle:
        handle.write(gzip.compress(raw, compresslevel=9, mtime=0))
    return hashlib.sha256(raw).hexdigest()


def pick(pool, index, count, avoid):
    """Deterministic distractors spread across a pool."""
    out = []
    step = max(1, len(pool) // (count + 1))
    i = index
    while len(out) < count:
        i = (i + step + 1) % len(pool)
        if pool[i] not in out and pool[i] != avoid:
            out.append(pool[i])
    return out


def order(options, seed):
    rotation = seed % len(options)
    return options[rotation:] + options[:rotation]


# ---------- Quran metadata (Tanzil, CC BY 3.0) ----------
meta = ET.parse(RAW / 'tanzil/quran-data.xml').getroot()
suras = [dict(s.attrib) for s in meta.iter('sura')]
juzs = [dict(j.attrib) for j in meta.iter('juz')]
assert len(suras) == 114 and len(juzs) == 30
quran = {}
for line in open(ROOT / 'content/tanzil-uthmani.txt', encoding='utf-8'):
    m = re.match(r'(\d+)\|(\d+)\|(.*)', line.rstrip('\n'))
    if m:
        quran[(int(m[1]), int(m[2]))] = m[3]
for s in suras:
    assert sum(1 for k in quran if k[0] == int(s['index'])) == int(s['ayas'])


def juz_of(sura, aya):
    current = 1
    for j in juzs:
        if (int(j['sura']), int(j['aya'])) <= (sura, aya):
            current = int(j['index'])
    return current


TANZIL = {'name': 'بيانات مشروع تنزيل للقرآن الكريم', 'url': 'https://tanzil.net/docs/quran_metadata'}
quiz = []


def add(qid, cat, level, question, options, answer, source):
    assert answer in options and len(set(options)) == len(options) >= 2
    quiz.append({'id': qid, 'c': cat, 'l': level, 'q': question, 'o': options,
                 'a': options.index(answer), 's': source})


names = ['سورة ' + s['name'] for s in suras]
for i, s in enumerate(suras):
    n, name = int(s['index']), names[i]
    counts = sorted({int(x['ayas']) for x in suras} - {int(s['ayas'])}, key=lambda c: (abs(c - int(s['ayas'])), c))
    opts = [ar(s['ayas'])] + [ar(c) for c in counts[1:4]]
    add(f'tz-ayas-{n}', 'qr', 3, f'كم عدد آيات {name}؟', order(opts, n), ar(s['ayas']), TANZIL)
    kind = 'مكية' if s['type'] == 'Meccan' else 'مدنية'
    add(f'tz-type-{n}', 'qr', 2, f'هل {name} مكية أم مدنية حسب بيانات مصحف المدينة في مشروع تنزيل؟',
        ['مكية', 'مدنية'], kind, TANZIL)
    near = [x for x in (n - 2, n + 1, n + 3, n - 1, n + 2, n + 4) if 1 <= x <= 114 and x != n][:3]
    add(f'tz-order-{n}', 'qr', 2, f'ما ترتيب {name} في المصحف الشريف؟',
        order([ar(n)] + [ar(x) for x in near], n), ar(n), TANZIL)
    j = juz_of(n, 1)
    jn = [x for x in (j - 1, j + 1, j + 2, j - 2, j + 3) if 1 <= x <= 30][:3]
    add(f'tz-juz-{n}', 'qr', 2, f'في أي جزء من أجزاء القرآن الكريم تبدأ {name}؟',
        order([f'الجزء {ar(j)}'] + [f'الجزء {ar(x)}' for x in jn], n), f'الجزء {ar(j)}', TANZIL)
    if n < 114:
        add(f'tz-next-{n}', 'qr', 2, f'ما السورة التي تلي {name} في ترتيب المصحف؟',
            order([names[i + 1]] + pick(names, i, 3, names[i + 1]), n), names[i + 1], TANZIL)

# ---------- Hisnul Muslim ----------
index = json.loads((RAW / 'hisn/index.json').read_text(encoding='utf-8-sig'))
chapters = list(index.values())[0]
hisn = []
for c in chapters:
    body = json.loads((RAW / f"hisn/{c['ID']}.json").read_text(encoding='utf-8-sig'))
    items = [{'t': x['ARABIC_TEXT'].strip(), 'r': int(x.get('REPEAT') or 1)} for x in list(body.values())[0]
             if x['ARABIC_TEXT'].strip()]
    hisn.append({'id': c['ID'], 'title': c['TITLE'].strip(), 'items': items})
assert len(hisn) == 132
HISN_URL = 'https://www.hisnmuslim.com/i/ar/{}'
titles = [h['title'] for h in hisn]
seen = {}
for h in hisn:
    for it in h['items']:
        seen.setdefault(norm(it['t']), set()).add(h['id'])
for ci, h in enumerate(hisn):
    for k, it in enumerate(h['items']):
        text = it['t']
        if '﴿' in text or len(seen[norm(text)]) > 1 or not 25 <= len(text) <= 320:
            continue
        add(f"hisn-{h['id']}-{k + 1}", 'dk', 2, 'في أي موضع يُقال هذا الذكر بحسب حصن المسلم؟\n' + text,
            order([h['title']] + pick(titles, ci, 3, h['title']), ci + k), h['title'],
            {'name': 'حصن المسلم · سعيد بن علي بن وهف القحطاني', 'url': HISN_URL.format(h['id'])})

# ---------- ArabicMMLU (CC BY-NC-SA 4.0), reviewed items only ----------
reviewed = {}
for line in open(ROOT / 'content/review/arabicmmlu-reviewed.tsv', encoding='utf-8'):
    qid, cat, level = line.split()
    reviewed[qid] = (cat, int(level))
PREFIX = {'Islamic Studies': 'g', 'Islamic Studies (Primary School)': 'p',
          'Islamic Studies (Middle School)': 'm', 'Islamic Studies (High School)': 'h'}
found = set()
for path in sorted(glob.glob(str(RAW / 'arabicmmlu/*/*.csv'))):
    folder, split = Path(path).parent.name, Path(path).stem
    for r in csv.DictReader(open(path, encoding='utf-8')):
        qid = PREFIX[folder] + split[0] + r['ID']
        if qid not in reviewed:
            continue
        found.add(qid)
        opts = [' '.join(r[f'Option {i}'].split()) for i in range(1, 6)]
        opts = [o for o in opts if o]
        answer = opts['ABCDE'.index(r['Answer Key'])]
        cat, level = reviewed[qid]
        add('mmlu-' + qid, cat, level, ' '.join(r['Question'].split()), opts, answer,
            {'name': 'ArabicMMLU · ' + folder, 'url': 'https://huggingface.co/datasets/MBZUAI/ArabicMMLU',
             'orig': r['Source'] if r['Source'].startswith('http') else ''})
assert found == set(reviewed), set(reviewed) - found

# ---------- Hadith collections (hadith-api, Unlicense) ----------
chapter_ts = (REPO / 'lib/hadith-chapters.ts').read_text(encoding='utf-8')
COLLECTIONS = [
    ('bukhari', 'صحيح البخاري', 'الإمام محمد بن إسماعيل البخاري'),
    ('muslim', 'صحيح مسلم', 'الإمام مسلم بن الحجاج النيسابوري'),
    ('abudawud', 'سنن أبي داود', 'الإمام أبو داود السجستاني'),
    ('tirmidhi', 'جامع الترمذي', 'الإمام أبو عيسى الترمذي'),
    ('nasai', 'سنن النسائي', 'الإمام أحمد بن شعيب النسائي'),
    ('ibnmajah', 'سنن ابن ماجه', 'الإمام محمد بن يزيد ابن ماجه'),
    ('malik', 'موطأ الإمام مالك', 'الإمام مالك بن أنس'),
    ('nawawi', 'الأربعون النووية', 'الإمام يحيى بن شرف النووي'),
    ('qudsi', 'الأحاديث القدسية الأربعون', ''),
    ('dehlawi', 'الأربعون للدهلوي', 'الشيخ ولي الله الدهلوي'),
]


def arabic_titles(key):
    block = re.search(key + r': \[(.*?)\n  \]', chapter_ts, re.S)
    if not block:
        return {}
    return {int(n): t for n, t in re.findall(r'\[(\d+), "([^"]+)"', block.group(1))}


library = []


def ref(key, h):
    # Muslim is cited by the Abd al-Baqi numbering (e.g. 1935.04); the others by their own numbers.
    if key == 'muslim' and h.get('arabicnumber'):
        return str(h['arabicnumber'])
    return str(h['hadithnumber'])


kitab_quiz = {}
for key, title, author in COLLECTIONS:
    data = json.loads((RAW / f'hadith/ara-{key}.json').read_text(encoding='utf-8'))
    names_ar = arabic_titles(key)
    sections = data['metadata']['sections']
    hadiths = [h for h in data['hadiths'] if h['text'].strip()]
    books = []
    for sec, label in sections.items():
        sec = int(sec)
        rows = [h for h in hadiths if h['reference']['book'] == sec]
        if not rows:
            continue
        books.append({'n': sec, 't': names_ar.get(sec) or label or title,
                      'h': [[ref(key, h), h['text'].strip(),
                             [g['grade'] + (' (' + g['name'] + ')' if g.get('name') else '') for g in h['grades']]]
                            for h in rows]})
    total = sum(len(b['h']) for b in books)
    assert total == len(hadiths), key
    digest = write(f'hadith/{key}.json.gz', {'key': key, 'title': title, 'author': author, 'books': books})
    library.append({'key': key, 'title': title, 'author': author, 'count': total, 'books': len(books),
                    'sha256': digest})
    if key in ('bukhari', 'muslim'):
        kitab_quiz[key] = (title, books)

# Kitab identification questions: unique short texts from the two Sahihs.
pool = []
for key, (title, books) in kitab_quiz.items():
    counts = {}
    for b in books:
        for _, text, _ in b['h']:
            counts[norm(text)] = counts.get(norm(text), 0) + 1
    kt = [b['t'] for b in books]
    per_book = []
    for bi, b in enumerate(books):
        rows = [(num, text) for num, text, _ in b['h'] if 60 <= len(text) <= 330 and counts[norm(text)] == 1
                and '﴿' not in text and '{' not in text
                and re.search('صَلَّى اللَّهُ عَلَيْهِ وَسَلَّمَ|صلى الله عليه وسلم', text)
                and not re.search('(بِمِثْلِهِ|بِمَعْنَاهُ|نَحْوَهُ|بِنَحْوِهِ|بِهَذَا الإِسْنَادِ|بهذا الإسناد|بمثله|نحوه)[\\s.،]*$', text)]
        per_book.append([(key, title, bi, kt, num, text) for num, text in rows])
    depth = 0
    while any(depth < len(r) for r in per_book):
        for r in per_book:
            if depth < len(r):
                pool.append(r[depth])
        depth += 1
need = 2040 - len(quiz)
take, by_source = [], {'bukhari': [], 'muslim': []}
for item in pool:
    by_source[item[0]].append(item)
for i in range(max(len(v) for v in by_source.values())):
    for key in ('bukhari', 'muslim'):
        if i < len(by_source[key]) and len(take) < need:
            take.append(by_source[key][i])
SUNNAH = {'bukhari': 'https://sunnah.com/bukhari:{}', 'muslim': 'https://sunnah.com/muslim:{}'}

for key, title, bi, kt, num, text in take:
    answer = kt[bi]
    add(f'kitab-{key}-{num.replace(".", "-")}', 'hd', 3, f'في أي كتاب من {title} ورد هذا الحديث؟\n{text}',
        order([answer] + pick(kt, bi, 3, answer), int(re.sub(r'\D', '', num) or 0)), answer,
        {'name': f'{title} · رقم {ar(num)}', 'url': SUNNAH[key].format(num.split('.')[0])})

assert len({q['id'] for q in quiz}) == len(quiz) >= 2000
norm_q = {}
for q in quiz:
    norm_q.setdefault(norm(q['q']), []).append(q['id'])
assert all(len(v) == 1 for v in norm_q.values()), [v for v in norm_q.values() if len(v) > 1][:3]

# ---------- Q&A ----------
qa = []
for h in hisn:
    qa.append({'id': f"qa-hisn-{h['id']}", 'c': 'dk', 'q': f"ما الأذكار الواردة في باب «{h['title']}» من حصن المسلم؟",
               'a': [it['t'] + (f" (يُكرر {ar(it['r'])} مرات)" if it['r'] > 1 else '') for it in h['items']],
               'x': 'نصوص الباب كما وردت في كتاب حصن المسلم.',
               's': {'name': 'حصن المسلم · ' + h['title'], 'url': HISN_URL.format(h['id'])}})
moyassar = json.load(gzip.open(ROOT / 'content/moyassar-v1.0.1.json.gz'))
topics = json.load(open(ROOT / 'content/batches/quran-topics.json', encoding='utf-8'))
verse_cat = {}
for section, _title, number, start, *rest in topics:
    for a in range(start, (rest[0] if rest else start) + 1):
        verse_cat.setdefault((number, a), {'prophets': 'nb', 'companions': 'sh', 'seerah': 'sr',
                                           'dhikr': 'dk', 'qa': 'aq'}[section])
for (s, a), text in sorted(quran.items()):
    if text.lstrip().startswith(('رَبَّنَا', 'رَبِّ')) and (s, a) not in verse_cat:
        verse_cat[(s, a)] = 'dk'
for s in range(67, 115):  # Juz 29 and 30, the most memorized parts
    for a in range(1, int(suras[s - 1]['ayas']) + 1):
        verse_cat.setdefault((s, a), 'qr')
for (s, a), cat in sorted(verse_cat.items()):
    record = moyassar[s - 1]['result'][a - 1]
    assert int(record['sura']) == s and int(record['aya']) == a
    qa.append({'id': f'qa-tafseer-{s}-{a}', 'c': cat,
               'q': f"ما تفسير قوله تعالى: ﴿{quran[(s, a)]}﴾ [{names[s - 1]}: {ar(a)}]؟",
               'a': [record['translation'].strip()], 'x': 'من التفسير الميسر.',
               's': {'name': 'التفسير الميسر · مجمع الملك فهد · QuranEnc',
                     'url': f'https://quranenc.com/ar/browse/arabic_moyassar/{s}#{a}'},
               'v': f'https://tanzil.net/#{s}:{a}'})
print("qa", len(qa)); assert len(qa) >= 1000 and len({x['id'] for x in qa}) == len(qa)

# ---------- OpenITI books (CC BY-NC-SA 4.0) ----------


def clean(line):
    line = re.sub(r'PageV\d+P\d+|ms\d+|@\w+', '', line)
    line = re.sub(r'^(# |~~|### \|+ ?|### \$ ?)', '', line)
    return re.sub(r'\s+', ' ', line).strip()


def openiti(name, start=None, stop=None, level=1, marker='|'):
    lines = (RAW / 'openiti' / name).read_text(encoding='utf-8').split('\n')
    header_end = next(i for i, l in enumerate(lines) if l.startswith('#META#Header#End'))
    lines = lines[header_end + 1:]
    offset = header_end + 2
    out, current = [], None
    for number, line in enumerate(lines, offset):
        if start and number < start or stop and number >= stop:
            continue
        head = re.match(r'^### (\|+|\$) ?(.*)', line)
        if head and (head.group(1) == marker if marker == '$' else
                     head.group(1).startswith('|') and len(head.group(1)) <= level):
            title = clean(head.group(2)).strip('[] ')
            if title and not re.fullmatch(r'[\d\s\-–.]+', title):
                current = {'t': title, 'p': []}
                out.append(current)
                continue
        text = clean(line)
        if not text or current is None:
            continue
        if line.startswith('~~') and current['p']:
            current['p'][-1] += ' ' + text
        else:
            current['p'].append(text)
    return [c for c in out if c['p']]


OPENITI = 'https://github.com/OpenITI'
books = [
    ('prophets', 'قصص الأنبياء من البداية والنهاية', 'الحافظ ابن كثير (ت ٧٧٤هـ)',
     openiti('0774IbnKathir.Bidaya.Shamela0004445-ara1.completed', 2524, 19096, level=2),
     OPENITI + '/0775AH/tree/master/data/0774IbnKathir/0774IbnKathir.Bidaya'),
    ('seerah', 'السيرة النبوية', 'ابن هشام (ت ٢١٣هـ)',
     openiti('0213IbnHisham.SiraNabawiyya.Shamela0023833-ara1.completed', level=2),
     OPENITI + '/0225AH/tree/master/data/0213IbnHisham/0213IbnHisham.SiraNabawiyya'),
    ('shamail', 'الشمائل المحمدية', 'الإمام الترمذي (ت ٢٧٩هـ)',
     openiti('0279Tirmidhi.ShamailMuhammadiyya.Shamela0013037-ara1', level=1),
     OPENITI + '/0300AH/tree/master/data/0279Tirmidhi/0279Tirmidhi.ShamailMuhammadiyya'),
    ('companions', 'الاستيعاب في معرفة الأصحاب', 'ابن عبد البر (ت ٤٦٣هـ)',
     openiti('0463IbnCabdBarr.IsticabFiMacrifatAshab.JK000778-ara1.mARkdown', marker='$'),
     OPENITI + '/0475AH/tree/master/data/0463IbnCabdBarr/0463IbnCabdBarr.IsticabFiMacrifatAshab'),
]
shelf = []
for key, title, author, chapters, url in books:
    assert len(chapters) > 20, key
    digest = write(f'books/{key}.json.gz', {'key': key, 'title': title, 'author': author, 'url': url,
                                            'chapters': chapters})
    shelf.append({'key': key, 'title': title, 'author': author, 'chapters': len(chapters), 'url': url,
                  'sha256': digest})

catalog = {
    'quiz': write('quiz.json.gz', quiz),
    'qa': write('qa.json.gz', qa),
    'hisn': write('hisn.json.gz', hisn),
}
summary = {'categories': CATS, 'counts': {'quiz': len(quiz), 'qa': len(qa), 'hisn': len(hisn)},
           'quizBySource': {p: sum(1 for q in quiz if q['id'].startswith(p)) for p in ('tz-', 'hisn-', 'mmlu-', 'kitab-')},
           'hadith': library, 'books': shelf, 'sha256': catalog}
(OUT / 'catalog.json').write_text(json.dumps(summary, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
print(json.dumps(summary['counts'], ensure_ascii=False), summary['quizBySource'],
      [(b['key'], b['chapters']) for b in shelf], sum(h['count'] for h in library))
