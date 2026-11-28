import {englishPage, robotsText, sitemap} from './seo.mjs';

// The site is public: search engines may index it and browsers revalidate on every visit.
const responseHeaders = {
  'Cache-Control': 'public, max-age=0, must-revalidate',
};
const generated = {
  '/robots.txt': [robotsText, 'text/plain'],
  '/sitemap.xml': [sitemap, 'application/xml'],
  '/en/': [englishPage, 'text/html'],
};

const publicPaths = new Set([
  '/', '/index.html', '/app.js', '/style.css', '/hero.webp', '/icon-192.png',
  '/icon-512.png', '/manifest.webmanifest', '/sw.js', '/tafseer.js',
  '/adhan.mp3', '/LICENSE.txt', '/ADHAN-LICENSE.txt', '/DATA-LICENSES.txt',
]);
const downloads = new Map([
  ['/downloads/ZAAD-TV.apk', ['ZAAD-TV.apk', 'application/vnd.android.package-archive']],
  ['/downloads/ZAAD-Mobile.apk', ['ZAAD-Mobile.apk', 'application/vnd.android.package-archive']],
  ['/downloads/ZAAD-iOS.ipa', ['ZAAD-iOS.ipa', 'application/octet-stream']],
]);


// Error reports: validated here, then emailed to the project's inbox through Resend's free plan.
// FormSubmit was tried first but answers server requests with a bot challenge.
export const REPORT_API = 'https://api.resend.com/emails';
export const REPORT_TO = 'zaad.islamic@outlook.sa';
const cors = {'Access-Control-Allow-Origin':'*', 'Access-Control-Allow-Methods':'POST, OPTIONS',
  'Access-Control-Allow-Headers':'Content-Type', 'Access-Control-Max-Age':'86400'};
const recent = new Map();
const json = (status, body) => new Response(JSON.stringify(body), {status, headers:{...responseHeaders, ...cors, 'Content-Type':'application/json; charset=utf-8'}});
const text = (value, max) => typeof value === 'string' ? value.trim().slice(0, max) : '';

export async function handleReport(request, env = {}, fetcher = fetch, now = Date.now()) {
  if (request.method === 'OPTIONS') return new Response(null, {status:204, headers:cors});
  if (request.method !== 'POST') return json(405, {ok:false, error:'method'});
  if (Number(request.headers.get('Content-Length') || 0) > 12000) return json(413, {ok:false, error:'size'});
  let body;
  try { body = JSON.parse(await request.text()); } catch { return json(400, {ok:false, error:'json'}); }
  const report = {
    section: text(body.section, 80), description: text(body.description, 4000), source: text(body.source, 600),
    email: text(body.email, 120), place: text(body.place, 300), platform: text(body.platform, 40), version: text(body.version, 30),
  };
  // Spam protection: a hidden field people never fill, a minimum time on the form, links limits and a per-sender pause.
  if (text(body.website, 200)) return json(200, {ok:true});
  if (!(Number(body.elapsed) >= 4000)) return json(400, {ok:false, error:'fast'});
  if (report.description.length < 10) return json(400, {ok:false, error:'description'});
  if ((report.description.match(/https?:\/\//g) || []).length > 3) return json(400, {ok:false, error:'links'});
  if (report.email && !/^[^\s@]{1,64}@[^\s@]{1,80}\.[^\s@]{2,}$/.test(report.email)) return json(400, {ok:false, error:'email'});
  const sender = request.headers.get('CF-Connecting-IP') || 'unknown';
  if (now - (recent.get(sender) || 0) < 60000) return json(429, {ok:false, error:'wait'});
  recent.set(sender, now);
  if (recent.size > 5000) recent.clear();
  if (!env.RESEND_API_KEY) {
    recent.delete(sender);
    return json(503, {ok:false, error:'relay', message:'Email delivery is not configured.'});
  }
  const rows = [['القسم', report.section || 'عام'], ['وصف الخطأ', report.description], ['مصدر التصحيح', report.source || '—'],
    ['بريد المرسل', report.email || '—'], ['الموضع', report.place || '—'], ['المنصة', report.platform || '—'], ['الإصدار', report.version || '—']];
  const escape = value => value.replace(/[&<>"]/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;'}[c]));
  const message = {
    from:'زاد <onboarding@resend.dev>', to:[REPORT_TO], subject:'زاد · بلاغ عن خطأ · ' + (report.section || 'عام'),
    text:rows.map(([k, v]) => k + ': ' + v).join('\n'),
    html:'<div dir="rtl"><h2>بلاغ جديد من زاد</h2><table>' + rows.map(([k, v]) =>
      '<tr><th align="right" valign="top">' + k + '</th><td style="white-space:pre-wrap">' + escape(v) + '</td></tr>').join('') + '</table></div>',
  };
  if (report.email) message.reply_to = report.email;
  try {
    const upstream = await fetcher(REPORT_API, {method:'POST', body:JSON.stringify(message),
      headers:{'Content-Type':'application/json', 'Authorization':'Bearer ' + env.RESEND_API_KEY}});
    const result = await upstream.json().catch(() => ({}));
    if (upstream.ok && result.id) return json(200, {ok:true});
    recent.delete(sender);
    return json(502, {ok:false, error:'relay', status:upstream.status, message:text(result.message || result.name || '', 300)});
  } catch {
    recent.delete(sender);
    return json(502, {ok:false, error:'relay'});
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.protocol !== 'https:') {
      url.protocol = 'https:';
      return new Response(null, {status:308, headers:{...responseHeaders, Location:url.href}});
    }
    const path = url.pathname;
    if (path === '/api/report') return handleReport(request, env);
    if (Object.hasOwn(generated, path)) {
      if (!['GET', 'HEAD'].includes(request.method)) {
        return new Response(null, {status:405, headers:{...responseHeaders, Allow:'GET, HEAD'}});
      }
      const [body, type] = generated[path];
      return new Response(request.method === 'HEAD' ? null : body, {
        headers:{...responseHeaders, 'Content-Type':type + '; charset=utf-8'},
      });
    }
    if (path === '/en') {
      url.pathname = '/en/';
      return new Response(null, {status:308, headers:{...responseHeaders, Location:url.href}});
    }
    const download = downloads.get(path);
    if (!download && !publicPaths.has(path) && !/^\/data\/[a-z0-9-]+\.json$/.test(path)) {
      return new Response('Not found.', {status:404, headers:responseHeaders});
    }
    if (!['GET', 'HEAD'].includes(request.method)) {
      return new Response(null, {status:405, headers:{...responseHeaders, Allow:'GET, HEAD'}});
    }
    const headers = new Headers(request.headers);
    headers.delete('Authorization');
    const assetUrl = new URL(path, url.origin);
    const response = await env.ASSETS.fetch(new Request(assetUrl, {method:request.method, headers}));
    const outputHeaders = new Headers(response.headers);
    for (const [name, value] of Object.entries(responseHeaders)) outputHeaders.set(name, value);
    if (download && response.ok) {
      const [filename, type] = download;
      outputHeaders.set('Content-Disposition', 'attachment; filename="' + filename + '"');
      outputHeaders.set('Content-Type', type);
      outputHeaders.set('X-Content-Type-Options', 'nosniff');
      outputHeaders.set('Cache-Control', 'no-store');
    }
    return new Response(response.body, {status:response.status, statusText:response.statusText, headers:outputHeaders});
  },
};
