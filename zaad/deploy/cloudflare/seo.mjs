export const origin = 'https://zaad-private-preview.vipkash13.workers.dev';

const pages = {
  ar: {
    path: '/',
    title: 'زاد | ZAAD - منصة إسلامية متكاملة مجانية',
    description: 'زاد منصة إسلامية مجانية وبدون إعلانات. اقرأ القرآن الكريم والتفسير الميسر، واستمع إلى التلاوات، وتصفّح الأحاديث والأذكار واطّلع على مواقيت الصلاة.',
  },
  en: {
    path: '/en/',
    title: 'ZAAD | Free Islamic Platform for Quran, Hadith and Prayer Times',
    description: 'ZAAD is a free, ad-free Islamic platform with the Quran, an Arabic tafsir, recitations, hadith, daily supplications, and prayer times.',
  },
};

const locales = Object.entries(pages);
const url = path => new URL(path, origin).href;
const alternates = [...locales, ['x-default', pages.ar]];
const robots = ['User-agent: *', 'Allow: /', 'Disallow: /api/', 'Sitemap: ' + url('/sitemap.xml'), ''];
export const robotsText = robots.join('\n');

export const sitemap = [
  '<?xml version="1.0" encoding="UTF-8"?>',
  '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">',
  ...locales.flatMap(([, page]) => [
    '  <url>',
    '    <loc>' + url(page.path) + '</loc>',
    ...alternates.map(([lang, target]) =>
      `    <xhtml:link rel="alternate" hreflang="${lang}" href="${url(target.path)}"/>`),
    '  </url>',
  ]),
  '</urlset>',
  '',
].join('\n');

function searchHead(lang, verification = '') {
  if (verification && !/^[\w-]+$/.test(verification)) {
    throw new Error('Invalid Google Search Console HTML meta verification token.');
  }
  const page = pages[lang];
  const schema = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebSite',
        '@id': url('/#website'),
        url: url('/'),
        name: 'زاد | ZAAD',
        alternateName: ['زاد', 'ZAAD'],
        inLanguage: ['ar', 'en'],
        publisher: {'@id': url('/#organization')},
      },
      {
        '@type': 'Organization',
        '@id': url('/#organization'),
        url: url('/'),
        name: 'زاد | ZAAD',
        logo: url('/icon-512.png'),
      },
      {
        '@type': 'WebPage',
        url: url(page.path),
        name: page.title,
        description: page.description,
        inLanguage: lang,
        isPartOf: {'@id': url('/#website')},
      },
    ],
  };
  return [
    `<title>${page.title}</title>`,
    `<meta name="description" content="${page.description}">`,
    `<link rel="canonical" href="${url(page.path)}">`,
    ...alternates.map(([language, target]) =>
      `<link rel="alternate" hreflang="${language}" href="${url(target.path)}">`),
    '<link rel="icon" type="image/png" sizes="192x192" href="/icon-192.png">',
    '<link rel="preload" as="image" href="/hero.webp">',
    ...(verification ? [`<meta name="google-site-verification" content="${verification}">`] : []),
    `<script type="application/ld+json">${JSON.stringify(schema)}</script>`,
  ].join('\n  ');
}

export function prepareArabicPage(html, verification = '') {
  const previous = /<!-- Cloudflare SEO -->[\s\S]*?<!-- End Cloudflare SEO -->/;
  const title = /<title>[^<]*<\/title>/;
  if (!title.test(html)) throw new Error('Missing title in the Arabic page.');
  const head = '<!-- Cloudflare SEO -->\n  ' + searchHead('ar', verification) + '\n  <!-- End Cloudflare SEO -->';
  if (previous.test(html)) return html.replace(previous, () => head);
  return html
    .replace(/^ *<meta name="description"[^>]*>\n/m, '')
    .replace(/^ *<link rel="icon"[^>]*>\n/m, '')
    .replace(title, () => head);
}

export const englishPage = `<!doctype html>
<html lang="en" dir="ltr">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <meta name="theme-color" content="#092c25">
  ${searchHead('en')}
  <link rel="stylesheet" href="/style.css">
</head>
<body>
  <main style="margin:0">
    <section class="hero" aria-labelledby="hero-title">
      <div class="brand"><img src="/icon-192.png" width="54" height="54" alt=""><strong>ZAAD</strong><small lang="ar">زاد</small></div>
      <h1 id="hero-title">Your free Islamic platform</h1>
      <p>${pages.en.description}</p>
      <p>Explore the Arabic platform without registering or subscribing.</p>
      <a class="pill" href="/" hreflang="ar">Open ZAAD in Arabic</a>
    </section>
    <nav class="choices" aria-label="Download ZAAD">
      <a class="pill" href="/downloads/ZAAD-TV.apk" download="ZAAD-TV.apk">Download for Android TV</a>
      <a class="pill" href="/downloads/ZAAD-Mobile.apk" download="ZAAD-Mobile.apk">Download for Android</a>
      <a class="pill" href="/downloads/ZAAD-iOS.ipa" download="ZAAD-iOS.ipa">Download for iPhone</a>
    </nav>
  </main>
</body>
</html>
`;
