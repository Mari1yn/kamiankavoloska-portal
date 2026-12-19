// Shared Trilingual SEO Renderer (uk / en / pl) for kamiankavoloska.org
export const BASE_URL = 'https://kamiankavoloska.org';

const VILLAGES_DICT = {"Батятичі": ["Batyatychi", "Batjatyczi"], "Белз": ["Belz", "Bełz"], "Белзець": ["Belzets", "Bełżec"], "Березина": ["Berezyna", "Brzezina"], "Бернсдорф": ["Bernsdorf", "Bernsdorf"], "Бесіди": ["Besidy", "Besidy"], "Бжоза-Крулевська": ["Brzoza Krolewska", "Brzoza Królewska"], "Бишків": ["Byshkiv", "Byszków"], "Боброїди": ["Bobroidy", "Bobroidy"], "Боратин": ["Boratyn", "Boratyn"], "Броди Королівські": ["Brody Korolivski", "Brody Królewskie"], "Брукенталь": ["Bruckenthal", "Bruckenthal"], "Буди": ["Budy", "Budy"], "Буди Монастирські": ["Budy Monastyrski", "Budy Monasterskie"], "Бутини": ["Butyny", "Butyny"], "Біла Піскова": ["Bila Piskova", "Biła Piskowa"], "В'язова": ["Vyazova", "Wjazowa"], "Вербляни": ["Verblyany", "Werblany"], "Верхрата": ["Verkhrata", "Werchrata"], "Верхрач": ["Verkhrach", "Werchracz"], "Винники": ["Vynnyky", "Winniki"], "Воля Велика": ["Volya Velyka", "Wola Wełyka"], "Воля Раніжовська": ["Volya Ranizhovska", "Wola Raniżowśka"], "Відень": ["Vienna", "Wiedeń"], "Вільки Мазовецькі": ["Vilky Mazovetski", "Wólka Mazowiecka"], "Гараєць": ["Harayets", "Harajeć"], "Голе": ["Hole", "Hołe"], "Голе Равське": ["Hole Ravske", "Hołe Rawskie"], "Гораєць": ["Horayets", "Horajeć"], "Городжів": ["Horodzhiv", "Horodżiw"], "Гребенне": ["Hrebenne", "Hrebenne"], "Гута Кришталева": ["Huta Kryshtaleva", "Huta Kryształewa"], "Гута Любицька": ["Huta Lyubytska", "Huta Lubyćka"], "Гійче": ["Hiiche", "Hujcze"], "Дернів": ["Derniv", "Derniw"], "Добросин": ["Dobrosyn", "Dobrosin"], "Дубляни": ["Dubliany", "Dublany"], "Дубрівка": ["Dubrivka", "Dubriwka"], "Жирава": ["Zhyrava", "Żyrawa"], "Жовква": ["Zhovkva", "Żółkiew"], "Журавці": ["Zhuravtsi", "Żurawci"], "Замок": ["Zamok", "Zamek"], "Замочок": ["Zamochok", "Zameczek"], "Заріччя": ["Zarichchya", "Zariczczja"], "Казумин": ["Kazumyn", "Kazumyn"], "Кам'яна Гора": ["Kamyana Hora", "Kamjana Hora"], "Кам'янка Волоська": ["Kamianka Voloska", "Kamionka Wołoska"], "Кам'янка Лісова": ["Kamianka Lisova", "Kamionka Leśna"], "Кам'янка Нова": ["Kamianka Nova", "Kamionka Nowa"], "Княжпіль": ["Knyazhpil", "Knjażpil"], "Коломия": ["Kolomyia", "Kołomyja"], "Корець": ["Korets", "Koreć"], "Криве": ["Kryve", "Krzywe"], "Крушина": ["Krushyna", "Kruszyna"], "Кулява": ["Kulyava", "Kulawa"], "Кунин": ["Kunyn", "Kunin"], "Купичволя": ["Kupychvolya", "Kupyczwola"], "Лавриків": ["Lavrykiv", "Ławryków"], "Липник": ["Lypnyk", "Lipnik"], "Липовець": ["Lypovets", "Łypoweć"], "Лужки": ["Luzhky", "Łużky"], "Львів": ["Lviv", "Lwów"], "Любеля": ["Lyubelya", "Lubela"], "Ліски": ["Lisky", "Lisky"], "Милява": ["Myliava", "Milawa"], "Мокротин": ["Mokrotyn", "Mokrotyn"], "Монастирок": ["Monastyrok", "Monasterek"], "Мощана": ["Moshchana", "Moszczana"], "Нова Кам'янка": ["Nova Kamianka", "Nowa Kamionka"], "Нова Скварява": ["Nova Skvariava", "Nowa Skwarzawa"], "Нове Село": ["Nove Selo", "Nowe Sioło"], "Новосілки Кардинальські": ["Novosilky Kardynalski", "Nowosiółki Kardynalskie"], "Нідерштадт": ["Niederstadt", "Niederstadt"], "Пили": ["Pyly", "Pyły"], "Пирятин": ["Pyriatyn", "Piratyn"], "Погарисько": ["Poharysko", "Pogarzysko"], "Помлинів": ["Pomlyniv", "Pomłynów"], "Потелич": ["Potelych", "Potylicz"], "Пристань": ["Prystan", "Prystań"], "Піддубці": ["Piddubtsi", "Piddubci"], "Пільце": ["Piltse", "Pólce"], "Рава-Руська": ["Rava-Ruska", "Rawa Ruska"], "Рата": ["Rata", "Rata"], "Руда Замкова": ["Ruda Zamkova", "Ruda Zamkowa"], "Руда Кам'янецька": ["Ruda Kamianetska", "Ruda Kamieniecka"], "Руда Крехівська": ["Ruda Krekhivska", "Ruda Krechowska"], "Руда Лавриківська": ["Ruda Lavrykivska", "Ruda Ławrykowska"], "Руда Лісна": ["Ruda Lisna", "Ruda Leśna"], "Руда Монастирська": ["Ruda Monastyrska", "Ruda Monasterska"], "Руда Погариська": ["Ruda Poharyska", "Ruda Pogarzyska"], "Синьковичі": ["Synkovychi", "Syńkowyczi"], "Старе Село": ["Stare Selo", "Stare Sioło"], "Старий Диків": ["Stary Dykiv", "Staryj Dykiw"], "Стрижів": ["Stryzhiv", "Stryżiw"], "Сідлиська": ["Sidlyska", "Sidłyśka"], "Тадані": ["Tadani", "Tadani"], "Тартаків": ["Tartakiv", "Tartakiw"], "Тудорковичі": ["Tudorkovychi", "Tudorkowyczi"], "Туринка": ["Turynka", "Turynka"], "Угнів": ["Uhniv", "Uhnów"], "Улицько": ["Ulytsko", "Ułyćko"], "Улицько-Середкевичі": ["Ulytsko-Seredkevychi", "Ułyćko-Seredkewyczi"], "Улянів": ["Ulyaniv", "Ulaniw"], "Хлівчани": ["Khlivchany", "Chlewczany"], "Хотилюб": ["Khotyliub", "Chotylub"], "Чаниж": ["Chanyzh", "Czanyż"], "Шендюхи": ["Shendyukhy", "Szendjuchy"], "Яворів": ["Yavoriv", "Jaworów"], "Янів": ["Yaniv", "Janiw"], "Яструбичі": ["Yastrubychi", "Jastrubyczi"]};

export function escHtml(s) {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function foldLatin(s) {
  return String(s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[łŁ]/g, m => (m === 'Ł' ? 'L' : 'l'))
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

export function translitUkToEn(str) {
  const s = String(str || '');
  const map = {
    'А':'A','Б':'B','В':'V','Г':'H','Ґ':'G','Д':'D','Е':'E','Є':'Ye','Ж':'Zh','З':'Z','И':'Y','І':'I','Ї':'Yi','Й':'Y',
    'К':'K','Л':'L','М':'M','Н':'N','О':'O','П':'P','Р':'R','С':'S','Т':'T','У':'U','Ф':'F','Х':'Kh','Ц':'Ts','Ч':'Ch','Ш':'Sh','Щ':'Shch','Ю':'Yu','Я':'Ya','Ь':'','’':'',"'":'',
    'а':'a','б':'b','в':'v','г':'h','ґ':'g','д':'d','е':'e','є':'ie','ж':'zh','з':'z','и':'y','і':'i','ї':'i','й':'i',
    'к':'k','л':'l','м':'m','н':'n','о':'o','п':'p','р':'r','с':'s','т':'t','у':'u','ф':'f','х':'kh','ц':'ts','ч':'ch','ш':'sh','щ':'shch','ю':'iu','я':'ia','ь':''
  };
  let out = '';
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (i === 0 || /\s|-/.test(s[i - 1])) {
      if (ch === 'є') { out += 'ye'; continue; }
      if (ch === 'ї') { out += 'yi'; continue; }
      if (ch === 'й') { out += 'y'; continue; }
      if (ch === 'ю') { out += 'yu'; continue; }
      if (ch === 'я') { out += 'ya'; continue; }
    }
    out += (ch in map) ? map[ch] : ch;
  }
  return out;
}

export function translitUkToPl(str) {
  const s = String(str || '');
  const map = {
    'А':'A','Б':'B','В':'W','Г':'H','Ґ':'G','Д':'D','Е':'E','Є':'Je','Ж':'Ż','З':'Z','И':'Y','І':'I','Ї':'Ji','Й':'J',
    'К':'K','Л':'Ł','М':'M','Н':'N','О':'O','П':'P','Р':'R','С':'S','Т':'T','У':'U','Ф':'F','Х':'Ch','Ц':'C','Ч':'Cz','Ш':'Sz','Щ':'Szcz','Ю':'Ju','Я':'Ja','Ь':'','’':'',"'":'',
    'а':'a','б':'b','в':'w','г':'h','ґ':'g','д':'d','е':'e','є':'je','ж':'ż','з':'z','и':'y','і':'i','ї':'ji','й':'j',
    'к':'k','л':'ł','м':'m','н':'n','о':'o','п':'p','р':'r','с':'s','т':'t','у':'u','ф':'f','х':'ch','ц':'c','ч':'cz','ш':'sz','щ':'szcz','ю':'ju','я':'ja','ь':''
  };
  let out = '';
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    out += (ch in map) ? map[ch] : ch;
  }
  return out;
}

export function localizeVillage(v, lang) {
  if (!v) return '';
  if (lang === 'uk' || lang === 'ua') return v;
  const entry = VILLAGES_DICT[v];
  if (entry) return lang === 'pl' ? (entry[1] || entry[0] || v) : (entry[0] || v);
  return lang === 'pl' ? translitUkToPl(v) : translitUkToEn(v);
}

export function localizeSurname(s, lang) {
  if (!s) return '';
  if (lang === 'uk' || lang === 'ua') return s;
  return lang === 'pl' ? translitUkToPl(s) : translitUkToEn(s);
}

const CAT_LABELS = {
  uk: { news: 'Новини', history: 'Історія та статті', metrics: 'Метричні книги', censuses: 'Переписи та кадастри', maps: 'Історичні карти', books: 'Книги та монографії', links: 'Корисні ресурси' },
  en: { news: 'News', history: 'History & Articles', metrics: 'Metric Books', censuses: 'Censuses & Cadastres', maps: 'Historical Maps', books: 'Books & Monographs', links: 'Useful Resources' },
  pl: { news: 'Aktualności', history: 'Historia i artykuły', metrics: 'Księgi metrykalne', censuses: 'Spisy i katastry', maps: 'Mapy historyczne', books: 'Książki i monografie', links: 'Przydatne zasoby' }
};

function renderPageShell({ lang, title, desc, canonical, alternates, jsonLd, kicker, heading, metaLine, bodyHtml, ctaUrl, ctaLabel, secondaryUrl, secondaryLabel, homeUrl, homeLabel }) {
  const htmlLang = lang === 'en' ? 'en' : (lang === 'pl' ? 'pl' : 'uk');
  const altTags = [
    `<link rel="alternate" hreflang="uk" href="${escHtml(alternates.uk)}" />`,
    `<link rel="alternate" hreflang="en" href="${escHtml(alternates.en)}" />`,
    `<link rel="alternate" hreflang="pl" href="${escHtml(alternates.pl)}" />`,
    `<link rel="alternate" hreflang="x-default" href="${escHtml(alternates.uk)}" />`
  ].join('\n  ');

  const navBtns = [
    { code: 'uk', label: 'UA', url: alternates.uk },
    { code: 'en', label: 'EN', url: alternates.en },
    { code: 'pl', label: 'PL', url: alternates.pl }
  ].map(b => `<a href="${escHtml(b.url)}" class="lang-pill${b.code === htmlLang ? ' active' : ''}">${b.label}</a>`).join('');

  return `<!DOCTYPE html>
<html lang="${htmlLang}">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escHtml(title)}</title>
  <meta name="description" content="${escHtml(desc)}" />
  <link rel="canonical" href="${escHtml(canonical)}" />
  ${altTags}
  <meta property="og:type" content="article" />
  <meta property="og:site_name" content="kamiankavoloska.org" />
  <meta property="og:title" content="${escHtml(title)}" />
  <meta property="og:description" content="${escHtml(desc)}" />
  <meta property="og:url" content="${escHtml(canonical)}" />
  <meta property="og:image" content="${BASE_URL}/og/library.png" />
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />
  <meta property="og:locale" content="${htmlLang === 'en' ? 'en_US' : (htmlLang === 'pl' ? 'pl_PL' : 'uk_UA')}" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="${escHtml(title)}" />
  <meta name="twitter:description" content="${escHtml(desc)}" />
  <meta name="twitter:image" content="${BASE_URL}/og/library.png" />
  <script type="application/ld+json">${JSON.stringify(jsonLd)}</script>
  <style>
    :root { --bg:#FAF8F4; --card:#FFFFFF; --ink:#1E242B; --muted:#6B655D; --burgundy:#7C2D2D; --border:#E7DFD3; --sage:#355E4B; }
    * { box-sizing:border-box; }
    body { margin:0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background:var(--bg); color:var(--ink); line-height:1.65; }
    .wrap { max-width:820px; margin:0 auto; padding:24px 18px 56px; }
    .topbar { display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:12px; padding-bottom:18px; border-bottom:1px solid var(--border); margin-bottom:24px; }
    .brand { font-family: Georgia, "Times New Roman", serif; font-weight:700; font-size:17px; color:var(--burgundy); text-decoration:none; }
    .langs { display:flex; gap:6px; flex-wrap:wrap; }
    .lang-pill { text-decoration:none; font-size:12px; font-weight:600; padding:5px 10px; border-radius:999px; border:1px solid var(--border); color:var(--ink); background:#fff; }
    .lang-pill.active { background:var(--burgundy); color:#fff; border-color:var(--burgundy); }
    .card { background:var(--card); border:1px solid var(--border); border-radius:18px; padding:28px 26px; box-shadow:0 2px 12px rgba(30,36,43,0.04); }
    .kicker { font-size:11px; font-weight:700; text-transform:uppercase; letter-spacing:.08em; color:var(--burgundy); margin:0 0 8px; }
    h1 { font-family: Georgia, "Times New Roman", serif; font-size:28px; line-height:1.25; margin:0 0 12px; color:var(--ink); }
    .meta { font-size:13px; color:var(--muted); margin:0 0 20px; }
    .content p { margin:0 0 14px; font-size:15.5px; white-space:pre-line; }
    .stats-grid { display:grid; grid-template-columns:repeat(auto-fit, minmax(140px, 1fr)); gap:12px; margin:18px 0 22px; }
    .stat-box { background:#FAF8F4; border:1px solid var(--border); border-radius:12px; padding:12px 14px; }
    .stat-val { font-family: Georgia, serif; font-size:22px; font-weight:700; color:var(--burgundy); }
    .stat-lbl { font-size:12px; color:var(--muted); }
    .actions { display:flex; flex-wrap:wrap; gap:10px; margin-top:26px; padding-top:20px; border-top:1px solid var(--border); }
    .btn-primary { display:inline-block; background:var(--burgundy); color:#fff; text-decoration:none; font-weight:600; font-size:14px; padding:11px 18px; border-radius:12px; }
    .btn-secondary { display:inline-block; background:#FAF8F4; color:var(--ink); border:1px solid var(--border); text-decoration:none; font-weight:600; font-size:14px; padding:10px 16px; border-radius:12px; }
    .footer { margin-top:28px; font-size:12px; color:var(--muted); text-align:center; }
    .footer a { color:var(--burgundy); text-decoration:none; }
  </style>
</head>
<body>
  <div class="wrap">
    <header class="topbar">
      <a href="${escHtml(homeUrl)}" class="brand">${escHtml(homeLabel)}</a>
      <nav class="langs" aria-label="Language">${navBtns}</nav>
    </header>
    <main class="card">
      <p class="kicker">${escHtml(kicker)}</p>
      <h1>${escHtml(heading)}</h1>
      ${metaLine ? `<p class="meta">${escHtml(metaLine)}</p>` : ''}
      <div class="content">${bodyHtml}</div>
      <div class="actions">
        <a href="${escHtml(ctaUrl)}" class="btn-primary">${escHtml(ctaLabel)}</a>
        ${secondaryUrl ? `<a href="${escHtml(secondaryUrl)}" target="_blank" rel="noopener" class="btn-secondary">${escHtml(secondaryLabel)}</a>` : ''}
      </div>
    </main>
    <footer class="footer">
      kamiankavoloska.org — <a href="${escHtml(homeUrl)}">${escHtml(homeLabel)}</a>
    </footer>
  </div>
</body>
</html>`;
}

export async function handleLibrarySeoRequest({ params, env }, lang) {
  const idNum = parseInt(String(params?.id || ''), 10);
  const spaLang = lang === 'en' ? 'en' : (lang === 'pl' ? 'pl' : 'ua');
  if (!idNum) {
    return Response.redirect(`${BASE_URL}/?lang=${spaLang}#/library`, 302);
  }
  const db = env.DB;
  let item = null;
  let aiTr = null;
  try {
    item = await db.prepare('SELECT * FROM library_items WHERE id = ?').bind(idNum).first();
    if (item && (lang === 'en' || lang === 'pl')) {
      const nativeTitle = String(item[`title_${lang}`] || '').trim();
      if (!nativeTitle) {
        const row = await db.prepare('SELECT content FROM ai_cache WHERE cache_key = ?').bind(`lib_tr:${idNum}:${lang}`).first();
        if (row && row.content) aiTr = JSON.parse(row.content);
      }
    }
  } catch (_) {}

  if (!item) {
    return new Response('Not found', { status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
  }

  const pick = (field) => {
    if (lang === 'en' || lang === 'pl') {
      const nat = String(item[`${field}_${lang}`] || '').trim();
      if (nat) return nat;
      if (aiTr && aiTr[field]) return String(aiTr[field]).trim();
    }
    return String(item[field] || '').trim();
  };

  const title = pick('title') || item.title;
  const subtitle = pick('subtitle');
  const description = pick('description');
  const content = pick('content');
  const catLabel = (CAT_LABELS[lang] || CAT_LABELS.uk)[item.category] || item.category;

  const siteName = lang === 'en'
    ? 'Kamianka Voloska — Genealogy Portal'
    : (lang === 'pl' ? 'Kamionka Wołoska — Portal Genealogiczny' : 'Кам’янка Волоська — Генеалогічний портал');
  const pageTitle = `${title} | ${siteName}`;
  const metaDesc = (description || content || subtitle || title).replace(/\s+/g, ' ').slice(0, 165);

  const alternates = {
    uk: `${BASE_URL}/library/${idNum}`,
    en: `${BASE_URL}/en/library/${idNum}`,
    pl: `${BASE_URL}/pl/library/${idNum}`
  };
  const canonical = alternates[lang] || alternates.uk;
  const spaUrl = `${BASE_URL}/?lang=${spaLang}#/library/${idNum}`;
  const homeUrl = `${BASE_URL}/?lang=${spaLang}`;

  const bodyText = content || description || '';
  const fmtInlineSeo = (s) => escHtml(s)
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/`([^`]+)`/g, '<code>$1</code>');
  const renderBlockSeo = (raw) => {
    const b = raw.trim();
    if (!b) return '';
    const imgM = b.match(/^!\[([^\]]*)\]\((\/assets\/[^\s)]+)\)$/);
    if (imgM) {
      return `<figure style="margin:18px 0;border:1px solid #E5DCCB;border-radius:14px;overflow:hidden;background:#FAF7F2;"><img src="${escHtml(imgM[2])}" alt="${escHtml(imgM[1])}" style="width:100%;height:auto;display:block;" />${imgM[1] ? `<figcaption style="padding:8px 12px;font-size:13px;color:#6B6258;">${escHtml(imgM[1])}</figcaption>` : ''}</figure>`;
    }
    if (b.startsWith('## ')) return `<h2>${fmtInlineSeo(b.slice(3))}</h2>`;
    if (b.startsWith('### ')) return `<h3>${fmtInlineSeo(b.slice(4))}</h3>`;
    if (b.startsWith('> ')) return `<blockquote style="border-left:4px solid #2D5A47;background:#ECF4F0;padding:10px 14px;border-radius:0 10px 10px 0;margin:14px 0;">${fmtInlineSeo(b.replace(/^>\s?/gm, ''))}</blockquote>`;
    const lines = b.split('\n').map(l => l.trim()).filter(Boolean);
    if (lines.length && lines.every(l => l.startsWith('- ') || l.startsWith('• '))) {
      return `<ul>${lines.map(l => `<li>${fmtInlineSeo(l.slice(2))}</li>`).join('')}</ul>`;
    }
    return `<p>${fmtInlineSeo(b).replace(/\n/g, '<br />')}</p>`;
  };
  const bodyHtml = bodyText
    ? bodyText.split(/\n{2,}/).map(renderBlockSeo).join('')
    : `<p>${escHtml(subtitle || title)}</p>`;

  const metaParts = [catLabel];
  if (item.years) metaParts.push(item.years);
  if (subtitle) metaParts.push(subtitle);
  if (item.created_at) metaParts.push(String(item.created_at).slice(0, 10));

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: title,
    description: metaDesc,
    inLanguage: lang === 'en' ? 'en' : (lang === 'pl' ? 'pl' : 'uk'),
    datePublished: item.created_at || undefined,
    dateModified: item.updated_at || item.created_at || undefined,
    mainEntityOfPage: canonical,
    publisher: {
      '@type': 'Organization',
      name: 'kamiankavoloska.org',
      url: BASE_URL
    }
  };

  const html = renderPageShell({
    lang,
    title: pageTitle,
    desc: metaDesc,
    canonical,
    alternates,
    jsonLd,
    kicker: lang === 'en' ? 'Library & Historical Sources' : (lang === 'pl' ? 'Biblioteka i źródła historyczne' : 'Бібліотека та історичні джерела'),
    heading: title,
    metaLine: metaParts.join(' · '),
    bodyHtml,
    ctaUrl: spaUrl,
    ctaLabel: lang === 'en' ? 'Open in Interactive Portal →' : (lang === 'pl' ? 'Otwórz w interaktywnym portalu →' : 'Відкрити в інтерактивному порталі →'),
    secondaryUrl: item.url || '',
    secondaryLabel: lang === 'en' ? 'Open Original Source ↗' : (lang === 'pl' ? 'Otwórz źródło oryginalne ↗' : 'Відкрити першоджерело ↗'),
    homeUrl,
    homeLabel: siteName
  });

  return new Response(html, {
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'public, max-age=1800'
    }
  });
}

async function resolveCanonicalSurname(db, rawSlug) {
  const exact = await db.prepare('SELECT surname FROM births WHERE LOWER(surname) = LOWER(?) LIMIT 1').bind(rawSlug).first();
  if (exact && exact.surname) return exact.surname;
  const exactM = await db.prepare('SELECT groom_surname AS surname FROM marriages WHERE LOWER(groom_surname) = LOWER(?) LIMIT 1').bind(rawSlug).first();
  if (exactM && exactM.surname) return exactM.surname;
  const exactD = await db.prepare('SELECT surname FROM deaths WHERE LOWER(surname) = LOWER(?) LIMIT 1').bind(rawSlug).first();
  if (exactD && exactD.surname) return exactD.surname;

  const targetFold = foldLatin(rawSlug);
  if (!targetFold) return rawSlug;
  const allS = await db.prepare("SELECT surname, COUNT(*) AS c FROM births WHERE surname IS NOT NULL AND TRIM(surname) != '' GROUP BY surname ORDER BY c DESC").all();
  for (const row of (allS.results || [])) {
    const s = row.surname;
    if (foldLatin(translitUkToEn(s)) === targetFold || foldLatin(translitUkToPl(s)) === targetFold) {
      return s;
    }
  }
  return rawSlug;
}

export async function handleSurnameSeoRequest({ params, env }, lang) {
  const rawSlug = decodeURIComponent(String(params?.slug || '')).trim();
  const spaLang = lang === 'en' ? 'en' : (lang === 'pl' ? 'pl' : 'ua');
  if (!rawSlug) {
    return Response.redirect(`${BASE_URL}/?lang=${spaLang}#/surname`, 302);
  }
  const db = env.DB;
  let cyrSurname = rawSlug;
  let bCnt = 0, mCnt = 0, dCnt = 0, minY = null, maxY = null, villages = [];
  try {
    cyrSurname = await resolveCanonicalSurname(db, rawSlug);
    const [bRes, mRes, dRes, vRes] = await Promise.all([
      db.prepare('SELECT COUNT(*) AS c, MIN(year) AS miny, MAX(year) AS maxy FROM births WHERE LOWER(surname) = LOWER(?)').bind(cyrSurname).first(),
      db.prepare('SELECT COUNT(*) AS c FROM marriages WHERE LOWER(groom_surname) = LOWER(?) OR LOWER(bride_surname) = LOWER(?)').bind(cyrSurname, cyrSurname).first(),
      db.prepare('SELECT COUNT(*) AS c FROM deaths WHERE LOWER(surname) = LOWER(?)').bind(cyrSurname).first(),
      db.prepare('SELECT village, COUNT(*) AS c FROM births WHERE LOWER(surname) = LOWER(?) AND village IS NOT NULL GROUP BY village ORDER BY c DESC LIMIT 6').bind(cyrSurname).all()
    ]);
    bCnt = Number(bRes?.c || 0);
    mCnt = Number(mRes?.c || 0);
    dCnt = Number(dRes?.c || 0);
    minY = bRes?.miny || null;
    maxY = bRes?.maxy || null;
    villages = (vRes?.results || []).map(v => ({ name: v.village, count: Number(v.c || 0) }));
  } catch (_) {}

  const total = bCnt + mCnt + dCnt;
  const period = (minY && maxY) ? `${minY}–${maxY}` : '1784–1938';
  const dispSurname = localizeSurname(cyrSurname, lang);
  const enSlug = translitUkToEn(cyrSurname);
  const plSlug = translitUkToPl(cyrSurname);
  const locVillages = villages.map(v => `${localizeVillage(v.name, lang)} (${v.count})`);

  const alternates = {
    uk: `${BASE_URL}/surname/${encodeURIComponent(cyrSurname)}`,
    en: `${BASE_URL}/en/surname/${encodeURIComponent(enSlug)}`,
    pl: `${BASE_URL}/pl/surname/${encodeURIComponent(plSlug)}`
  };
  const canonical = alternates[lang] || alternates.uk;
  const spaUrl = `${BASE_URL}/?lang=${spaLang}#/surname/${encodeURIComponent(cyrSurname)}`;
  const homeUrl = `${BASE_URL}/?lang=${spaLang}`;

  const siteName = lang === 'en'
    ? 'Kamianka Voloska — Genealogy Portal'
    : (lang === 'pl' ? 'Kamionka Wołoska — Portal Genealogiczny' : 'Кам’янка Волоська — Генеалогічний портал');

  let title, desc, kicker, heading, bodyHtml, ctaLabel;
  if (lang === 'en') {
    title = `${dispSurname} (${cyrSurname}) Family — Kamianka Voloska (${period}) | kamiankavoloska.org`;
    desc = `Genealogy of the ${dispSurname} (${cyrSurname}) surname in Kamianka Voloska parish, Galicia: ${total} archival metric records (${bCnt} births, ${mCnt} marriages, ${dCnt} deaths) from ${period}.${locVillages.length ? ' Hamlets: ' + locVillages.join(', ') + '.' : ''}`;
    kicker = 'Parish Surname Dossier · Galicia (1784–1938)';
    heading = `${dispSurname} Family (${cyrSurname})`;
    bodyHtml = `
      <p>${escHtml(desc)}</p>
      <div class="stats-grid">
        <div class="stat-box"><div class="stat-val">${total}</div><div class="stat-lbl">Total records</div></div>
        <div class="stat-box"><div class="stat-val">${bCnt}</div><div class="stat-lbl">Births</div></div>
        <div class="stat-box"><div class="stat-val">${mCnt}</div><div class="stat-lbl">Marriages</div></div>
        <div class="stat-box"><div class="stat-val">${dCnt}</div><div class="stat-lbl">Deaths</div></div>
      </div>
      ${locVillages.length ? `<p><strong>Main hamlets:</strong> ${escHtml(locVillages.join(', '))}</p>` : ''}
      <p>Explore full metric records, house numbers, family trees, and digitized archival scans in the interactive portal.</p>`;
    ctaLabel = 'Open Interactive Family Page →';
  } else if (lang === 'pl') {
    title = `Ród ${dispSurname} (${cyrSurname}) — Kamionka Wołoska (${period}) | kamiankavoloska.org`;
    desc = `Genealogia nazwiska ${dispSurname} (${cyrSurname}) w parafii Kamionka Wołoska (Galicja): ${total} wpisów metrykalnych (${bCnt} urodzeń, ${mCnt} ślubów, ${dCnt} zgonów) z lat ${period}.${locVillages.length ? ' Przysiółki: ' + locVillages.join(', ') + '.' : ''}`;
    kicker = 'Karta rodu · Parafia Kamionka Wołoska (1784–1938)';
    heading = `Ród ${dispSurname} (${cyrSurname})`;
    bodyHtml = `
      <p>${escHtml(desc)}</p>
      <div class="stats-grid">
        <div class="stat-box"><div class="stat-val">${total}</div><div class="stat-lbl">Łącznie wpisów</div></div>
        <div class="stat-box"><div class="stat-val">${bCnt}</div><div class="stat-lbl">Urodzenia</div></div>
        <div class="stat-box"><div class="stat-val">${mCnt}</div><div class="stat-lbl">Śluby</div></div>
        <div class="stat-box"><div class="stat-val">${dCnt}</div><div class="stat-lbl">Zgony</div></div>
      </div>
      ${locVillages.length ? `<p><strong>Główne przysiółki:</strong> ${escHtml(locVillages.join(', '))}</p>` : ''}
      <p>Przeglądaj pełne akta metrykalne, numery domów, drzewa genealogiczne i skany ksiąg w interaktywnym portalu.</p>`;
    ctaLabel = 'Otwórz interaktywną stronę rodu →';
  } else {
    title = `Рід ${cyrSurname} — Кам’янка Волоська (${period}) | kamiankavoloska.org`;
    desc = `Генеалогічна сторінка прізвища ${cyrSurname} у парафії Кам’янка Волоська: ${total} архівних записів (${bCnt} народжень, ${mCnt} шлюбів, ${dCnt} смертей) за ${period} рр.${locVillages.length ? ' Присілки: ' + locVillages.join(', ') + '.' : ''}`;
    kicker = 'Сторінка роду · Парафія Кам’янка Волоська (1784–1938)';
    heading = `Рід ${cyrSurname}`;
    bodyHtml = `
      <p>${escHtml(desc)}</p>
      <div class="stats-grid">
        <div class="stat-box"><div class="stat-val">${total}</div><div class="stat-lbl">Усього записів</div></div>
        <div class="stat-box"><div class="stat-val">${bCnt}</div><div class="stat-lbl">Народження</div></div>
        <div class="stat-box"><div class="stat-val">${mCnt}</div><div class="stat-lbl">Шлюби</div></div>
        <div class="stat-box"><div class="stat-val">${dCnt}</div><div class="stat-lbl">Смерті</div></div>
      </div>
      ${locVillages.length ? `<p><strong>Основні присілки:</strong> ${escHtml(locVillages.join(', '))}</p>` : ''}
      <p>Переглядайте повні метричні записи, номери будинків, родинні дерева та оцифровані скани книг в інтерактивному порталі.</p>`;
    ctaLabel = 'Відкрити інтерактивну сторінку роду →';
  }

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name: title,
    description: desc,
    inLanguage: lang === 'en' ? 'en' : (lang === 'pl' ? 'pl' : 'uk'),
    url: canonical
  };

  const html = renderPageShell({
    lang,
    title,
    desc,
    canonical,
    alternates,
    jsonLd,
    kicker,
    heading,
    metaLine: `${period} · ${enSlug} / ${plSlug} / ${cyrSurname}`,
    bodyHtml,
    ctaUrl: spaUrl,
    ctaLabel,
    secondaryUrl: '',
    secondaryLabel: '',
    homeUrl,
    homeLabel: siteName
  });

  return new Response(html, {
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'public, max-age=1800'
    }
  });
}


// =========================================================================
// Trilingual Village / Hamlet SEO Page (/village/[slug], /en/village/[slug], /pl/village/[slug])
// =========================================================================
export function villageSlugForLang(cyrVillage, lang) {
  if (!cyrVillage) return '';
  if (lang === 'uk' || lang === 'ua') return cyrVillage;
  const loc = localizeVillage(cyrVillage, lang);
  return loc || (lang === 'pl' ? translitUkToPl(cyrVillage) : translitUkToEn(cyrVillage));
}

async function resolveVillageFromSlug(db, rawSlug) {
  const decoded = decodeURIComponent(String(rawSlug || '')).trim().replace(/-/g, ' ');
  if (!decoded) return '';
  const hasCyr = /[А-Яа-яІіЇїЄєҐґ]/.test(decoded);

  // Check VILLAGES_DICT first (handles exact Cyrillic, EN, PL, or folded Latin)
  if (hasCyr && VILLAGES_DICT[decoded]) return decoded;
  const foldedTarget = foldLatin(decoded);
  if (foldedTarget) {
    for (const [cyr, pair] of Object.entries(VILLAGES_DICT)) {
      if (foldLatin(cyr) === foldedTarget || foldLatin(pair[0]) === foldedTarget || foldLatin(pair[1]) === foldedTarget) {
        return cyr;
      }
      if (foldLatin(translitUkToEn(cyr)) === foldedTarget || foldLatin(translitUkToPl(cyr)) === foldedTarget) {
        return cyr;
      }
    }
  }

  // Fallback: query distinct villages from D1
  try {
    const res = await db.prepare(`
      SELECT village, COUNT(*) AS c FROM births
      WHERE village IS NOT NULL AND TRIM(village) != ''
      GROUP BY village ORDER BY c DESC LIMIT 300
    `).all();
    const rows = res.results || [];
    if (hasCyr) {
      const low = decoded.toLowerCase();
      const exact = rows.find(r => String(r.village).toLowerCase() === low);
      if (exact) return exact.village;
    } else if (foldedTarget) {
      for (const r of rows) {
        const v = String(r.village || '');
        if (foldLatin(translitUkToEn(v)) === foldedTarget || foldLatin(translitUkToPl(v)) === foldedTarget) {
          return v;
        }
      }
    }
  } catch (_) {}

  return hasCyr ? decoded : '';
}

export async function handleVillageSeoRequest({ params, env }, lang) {
  const db = env.DB;
  const rawSlug = params?.slug || '';
  const cyrVillage = await resolveVillageFromSlug(db, rawSlug);
  const spaLang = lang === 'en' ? 'en' : (lang === 'pl' ? 'pl' : 'ua');

  if (!cyrVillage) {
    return new Response('Village not found', { status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
  }

  let bCnt = 0, mCnt = 0, dCnt = 0, gCnt = 0, hCnt = 0, minY = null, maxY = null;
  let topSurnames = [];
  try {
    const [bRes, mRes, dRes, gRes, hRes, sRes] = await Promise.all([
      db.prepare('SELECT COUNT(*) AS c, MIN(year) AS miny, MAX(year) AS maxy FROM births WHERE village = ?').bind(cyrVillage).first(),
      db.prepare('SELECT COUNT(*) AS c FROM marriages WHERE groom_village = ? OR bride_village = ?').bind(cyrVillage, cyrVillage).first(),
      db.prepare('SELECT COUNT(*) AS c FROM deaths WHERE village = ?').bind(cyrVillage).first(),
      db.prepare('SELECT COUNT(*) AS c FROM graves WHERE cemetery = ?').bind(cyrVillage).first(),
      db.prepare("SELECT COUNT(DISTINCT house) AS c FROM births WHERE village = ? AND house IS NOT NULL AND TRIM(house) != ''").bind(cyrVillage).first(),
      db.prepare("SELECT surname, COUNT(*) AS c FROM births WHERE village = ? AND surname IS NOT NULL AND TRIM(surname) != '' GROUP BY surname ORDER BY c DESC LIMIT 25").bind(cyrVillage).all()
    ]);
    bCnt = Number(bRes?.c || 0);
    mCnt = Number(mRes?.c || 0);
    dCnt = Number(dRes?.c || 0);
    gCnt = Number(gRes?.c || 0);
    hCnt = Number(hRes?.c || 0);
    minY = bRes?.miny || null;
    maxY = bRes?.maxy || null;
    topSurnames = (sRes?.results || []).map(r => ({ surname: r.surname, count: Number(r.c || 0) }));
  } catch (_) {}

  const total = bCnt + mCnt + dCnt + gCnt;
  const period = (minY && maxY) ? `${minY}–${maxY}` : '1784–1938';
  const dispVillage = localizeVillage(cyrVillage, lang);
  const enSlug = villageSlugForLang(cyrVillage, 'en');
  const plSlug = villageSlugForLang(cyrVillage, 'pl');

  const alternates = {
    uk: `${BASE_URL}/village/${encodeURIComponent(cyrVillage)}`,
    en: `${BASE_URL}/en/village/${encodeURIComponent(enSlug)}`,
    pl: `${BASE_URL}/pl/village/${encodeURIComponent(plSlug)}`
  };
  const canonical = alternates[lang] || alternates.uk;
  const spaUrl = `${BASE_URL}/?lang=${spaLang}#/search?village=${encodeURIComponent(cyrVillage)}`;
  const homeUrl = `${BASE_URL}/?lang=${spaLang}`;

  const siteName = lang === 'en'
    ? 'Kamianka Voloska — Genealogy Portal'
    : (lang === 'pl' ? 'Kamionka Wołoska — Portal Genealogiczny' : 'Кам’янка Волоська — Генеалогічний портал');

  const surnameLinksHtml = topSurnames.length
    ? topSurnames.map(s => {
        const sUrl = lang === 'en'
          ? `${BASE_URL}/en/surname/${encodeURIComponent(translitUkToEn(s.surname))}`
          : (lang === 'pl'
              ? `${BASE_URL}/pl/surname/${encodeURIComponent(translitUkToPl(s.surname))}`
              : `${BASE_URL}/surname/${encodeURIComponent(s.surname)}`);
        const sLabel = localizeSurname(s.surname, lang);
        return `<a href="${escHtml(sUrl)}" style="display:inline-block;margin:3px 6px 3px 0;padding:3px 9px;border-radius:8px;border:1px solid var(--border);background:#FAF8F4;color:var(--ink);text-decoration:none;font-size:13px;">${escHtml(sLabel)} <span style="color:var(--muted);">(${s.count})</span></a>`;
      }).join('')
    : '';

  let title, desc, kicker, heading, bodyHtml, ctaLabel;
  if (lang === 'en') {
    title = `${dispVillage} (${cyrVillage}) — Parish Metric Records (${period}) | kamiankavoloska.org`;
    desc = `Genealogy and archival metric books of ${dispVillage} (${cyrVillage}), Kamianka Voloska parish, Galicia: ${total} records (${bCnt} births, ${mCnt} marriages, ${dCnt} deaths${gCnt ? ', ' + gCnt + ' graves' : ''}) across ${hCnt} numbered houses (${period}).`;
    kicker = 'Parish Village & Hamlet Archive · Galicia (1784–1938)';
    heading = `${dispVillage} (${cyrVillage})`;
    bodyHtml = `
      <p>${escHtml(desc)}</p>
      <div class="stats-grid">
        <div class="stat-box"><div class="stat-val">${total}</div><div class="stat-lbl">Total records</div></div>
        <div class="stat-box"><div class="stat-val">${bCnt}</div><div class="stat-lbl">Births</div></div>
        <div class="stat-box"><div class="stat-val">${mCnt}</div><div class="stat-lbl">Marriages</div></div>
        <div class="stat-box"><div class="stat-val">${dCnt}</div><div class="stat-lbl">Deaths</div></div>
      </div>
      ${surnameLinksHtml ? `<p><strong>Most frequent surnames in ${escHtml(dispVillage)}:</strong></p><div style="margin:8px 0 16px;">${surnameLinksHtml}</div>` : ''}
      <p>Search residents by house number, browse digitized Greek-Catholic and Roman-Catholic metric book scans, and explore family trees in the interactive portal.</p>`;
    ctaLabel = `Search ${dispVillage} Records →`;
  } else if (lang === 'pl') {
    title = `${dispVillage} (${cyrVillage}) — Księgi metrykalne (${period}) | kamiankavoloska.org`;
    desc = `Genealogia i archiwalne księgi metrykalne miejscowości ${dispVillage} (${cyrVillage}), parafia Kamionka Wołoska (Galicja): ${total} wpisów (${bCnt} urodzeń, ${mCnt} ślubów, ${dCnt} zgonów${gCnt ? ', ' + gCnt + ' nagrobków' : ''}) z ${hCnt} numerów domów (${period}).`;
    kicker = 'Archiwum wsi / przysiółka · Parafia Kamionka Wołoska (1784–1938)';
    heading = `${dispVillage} (${cyrVillage})`;
    bodyHtml = `
      <p>${escHtml(desc)}</p>
      <div class="stats-grid">
        <div class="stat-box"><div class="stat-val">${total}</div><div class="stat-lbl">Łącznie wpisów</div></div>
        <div class="stat-box"><div class="stat-val">${bCnt}</div><div class="stat-lbl">Urodzenia</div></div>
        <div class="stat-box"><div class="stat-val">${mCnt}</div><div class="stat-lbl">Śluby</div></div>
        <div class="stat-box"><div class="stat-val">${dCnt}</div><div class="stat-lbl">Zgony</div></div>
      </div>
      ${surnameLinksHtml ? `<p><strong>Najczęstsze nazwiska w miejscowości ${escHtml(dispVillage)}:</strong></p><div style="margin:8px 0 16px;">${surnameLinksHtml}</div>` : ''}
      <p>Przeglądaj mieszkańców według numerów domów, skany ksiąg metrykalnych i drzewa genealogiczne w interaktywnym portalu.</p>`;
    ctaLabel = `Szukaj wpisów z ${dispVillage} →`;
  } else {
    title = `${cyrVillage} — Метричні книги та генеалогія (${period}) | kamiankavoloska.org`;
    desc = `Архівні метричні книги та генеалогія села/присілка ${cyrVillage} (парафія Кам’янка Волоська, Галичина): ${total} записів (${bCnt} народжень, ${mCnt} шлюбів, ${dCnt} смертей${gCnt ? ', ' + gCnt + ' поховань' : ''}) у ${hCnt} будинках за ${period} рр.`;
    kicker = 'Архів села / присілка · Парафія Кам’янка Волоська (1784–1938)';
    heading = cyrVillage;
    bodyHtml = `
      <p>${escHtml(desc)}</p>
      <div class="stats-grid">
        <div class="stat-box"><div class="stat-val">${total}</div><div class="stat-lbl">Усього записів</div></div>
        <div class="stat-box"><div class="stat-val">${bCnt}</div><div class="stat-lbl">Народження</div></div>
        <div class="stat-box"><div class="stat-val">${mCnt}</div><div class="stat-lbl">Шлюби</div></div>
        <div class="stat-box"><div class="stat-val">${dCnt}</div><div class="stat-lbl">Смерті</div></div>
      </div>
      ${surnameLinksHtml ? `<p><strong>Найпоширеніші прізвища у ${escHtml(cyrVillage)}:</strong></p><div style="margin:8px 0 16px;">${surnameLinksHtml}</div>` : ''}
      <p>Переглядайте мешканців за номерами будинків, оцифровані скани греко-католицьких і римо-католицьких метрик та родинні дерева в інтерактивному порталі.</p>`;
    ctaLabel = `Шукати записи по ${cyrVillage} →`;
  }

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'CollectionPage',
        name: title,
        description: desc,
        inLanguage: lang === 'en' ? 'en' : (lang === 'pl' ? 'pl' : 'uk'),
        url: canonical,
        about: {
          '@type': 'Place',
          name: dispVillage,
          alternateName: [cyrVillage, enSlug, plSlug]
        }
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: siteName, item: homeUrl },
          { '@type': 'ListItem', position: 2, name: dispVillage, item: canonical }
        ]
      }
    ]
  };

  const html = renderPageShell({
    lang,
    title,
    desc,
    canonical,
    alternates,
    jsonLd,
    kicker,
    heading,
    metaLine: `${period} · ${enSlug} / ${plSlug} / ${cyrVillage}`,
    bodyHtml,
    ctaUrl: spaUrl,
    ctaLabel,
    secondaryUrl: '',
    secondaryLabel: '',
    homeUrl,
    homeLabel: siteName
  });

  return new Response(html, {
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'public, max-age=1800'
    }
  });
}
