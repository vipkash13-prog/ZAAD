// "Contact us" page and the error-report form, relayed by the ZAAD Worker to zaad.islamic@outlook.sa.
import { element } from './library.js';

export const NOTICE = [
  'نسعى في زاد إلى تقديم محتوى إسلامي موثوق، وندرك أن العمل البشري لا يخلو من الخطأ أو السهو. إذا لاحظت خطأً أو معلومة غير صحيحة، نرجو إبلاغنا لتصحيحها، مع ذكر المصدر إن أمكن.',
  'جزاكم الله خيرًا على مساهمتكم في نشر العلم النافع.',
  'زاد — صدقة جارية للجميع، نسأل الله القبول والإخلاص.',
];
export const THANKS = 'شكرًا لمساهمتك في تصحيح المحتوى، جزاك الله خيرًا';
const WORKER = 'https://zaad-private-preview.vipkash13.workers.dev';
const endpoint = () => (location.origin === WORKER ? '' : WORKER) + '/api/report';
const ERRORS = {
  wait: 'أُرسل بلاغ من جهازك قبل قليل. انتظر دقيقة ثم أعد المحاولة.',
  fast: 'تأكد من كتابة وصف الخطأ ثم أعد الإرسال.',
  description: 'اكتب وصفًا للخطأ لا يقل عن عشرة أحرف.',
  email: 'البريد الإلكتروني غير صحيح، صححه أو اتركه فارغًا.',
  links: 'قلّل الروابط في الوصف إلى ثلاثة على الأكثر.',
};

export function noticeCard() {
  const card = element('article', null, 'entry notice');
  card.append(...NOTICE.map((line, i) => element('p', line, i === NOTICE.length - 1 ? 'signature' : '')));
  const link = element('a', '⚑ الإبلاغ عن خطأ', 'pill report');
  link.href = '#contact';
  card.append(link);
  return card;
}

function platform() {
  if (window.ZaadNative) return document.body.classList.contains('tv') ? 'تلفزيون أندرويد' : 'أندرويد';
  if (location.protocol === 'file:') return 'تطبيق آيفون';
  return /iPhone|iPad/.test(navigator.userAgent) ? 'الموقع على آيفون' : 'الموقع';
}

export function contactView(target, place, sections, version) {
  const started = Date.now();
  const form = element('form', null, 'entry report-form');
  form.noValidate = true;
  const field = (label, control, hint) => {
    const wrap = element('label', label);
    wrap.append(control);
    if (hint) wrap.append(element('small', hint));
    return wrap;
  };
  const section = element('select');
  section.name = 'section';
  section.append(new Option('عام', 'عام'), ...sections.map(([id, title]) => new Option(title, title)));
  place = place ? decodeURIComponent(place) : '';
  const fromSection = sections.find(([id]) => id === place.split(/[/=]/)[0]);
  if (fromSection) section.value = fromSection[1];
  const description = element('textarea');
  description.required = true;
  description.rows = 5;
  description.maxLength = 4000;
  const source = element('input');
  source.maxLength = 600;
  const email = element('input');
  email.type = 'email';
  email.maxLength = 120;
  email.autocomplete = 'email';
  email.dir = 'ltr';
  const trap = element('input');
  trap.name = 'website';
  trap.tabIndex = -1;
  trap.autocomplete = 'off';
  const trapWrap = element('div', null, 'trap');
  trapWrap.setAttribute('aria-hidden', 'true');
  trapWrap.append(trap);
  const status = element('p', null, 'report-status');
  status.setAttribute('role', 'status');
  const send = element('button', 'إرسال البلاغ', 'primary');
  send.type = 'submit';
  form.append(element('h3', 'الإبلاغ عن خطأ أو ملاحظة'),
    field('القسم', section),
    field('وصف الخطأ *', description, 'اذكر موضع الخطأ والتصحيح المقترح.'),
    field('مصدر التصحيح (اختياري)', source, 'مثل: اسم الكتاب ورقم الحديث أو الصفحة أو رابط.'),
    field('بريدك الإلكتروني (اختياري)', email, 'لنراسلك عند الحاجة فقط.'),
    trapWrap, send, status);
  if (place) form.append(element('p', 'الموضع المرفق تلقائيًا: ' + place, 'note'));
  form.onsubmit = async event => {
    event.preventDefault();
    if (description.value.trim().length < 10) {
      status.textContent = ERRORS.description;
      description.focus();
      return;
    }
    if (email.value.trim() && !email.checkValidity()) {
      status.textContent = ERRORS.email;
      email.focus();
      return;
    }
    send.disabled = true;
    status.textContent = 'جارٍ الإرسال…';
    try {
      const response = await fetch(endpoint(), {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({
        section:section.value, description:description.value, source:source.value, email:email.value.trim(),
        place, platform:platform(), version, website:trap.value, elapsed:Date.now() - started,
      })});
      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result.ok) throw new Error(result.error || 'relay');
      const done = element('article', null, 'entry report-done');
      done.append(element('h3', THANKS), element('p', NOTICE[2], 'signature'));
      form.replaceWith(done);
      done.setAttribute('tabindex', '-1');
      done.focus();
    } catch (error) {
      status.textContent = ERRORS[error.message] || 'تعذّر الإرسال الآن. تحقق من الاتصال بالإنترنت ثم أعد المحاولة.';
      send.disabled = false;
    }
  };
  target.replaceChildren(noticeCard(), form);
  target.querySelector('.notice .report')?.remove();
}
