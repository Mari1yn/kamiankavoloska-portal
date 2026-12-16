import { BASE_URL, escHtml, translitUkToEn, translitUkToPl, villageSlugForLang } from './_seo.js';

function urlEntry(loc, alternates, changefreq, priority, lastmod) {
  const altLines = alternates
    ? [
        `    <xhtml:link rel="alternate" hreflang="uk" href="${escHtml(alternates.uk)}" />`,
        `    <xhtml:link rel="alternate" hreflang="en" href="${escHtml(alternates.en)}" />`,
        `    <xhtml:link rel="alternate" hreflang="pl" href="${escHtml(alternates.pl)}" />`,
        `    <xhtml:link rel="alternate" hreflang="x-default" href="${escHtml(alternates.uk)}" />`
      ].join('\n')
    : '';
  const lm = lastmod ? `\n    <lastmod>${escHtml(String(lastmod).slice(0, 10))}</lastmod>` : '';
  return `  <url>\n    <loc>${escHtml(loc)}</loc>${lm}${altLines ? '\n' + altLines : ''}\n    <changefreq>${changefreq}</changefreq>\n    <priority>${priority}</priority>\n  </url>`;
}

export async function onRequestGet({ env }) {
  const db = env.DB;
  const entries = [];

  // 1. Main entrypoints (UA, EN, PL)
  const homeAlts = { uk: `${BASE_URL}/`, en: `${BASE_URL}/?lang=en`, pl: `${BASE_URL}/?lang=pl` };
  entries.push(urlEntry(homeAlts.uk, homeAlts, 'daily', '1.0'));
  entries.push(urlEntry(homeAlts.en, homeAlts, 'daily', '0.9'));
  entries.push(urlEntry(homeAlts.pl, homeAlts, 'daily', '0.9'));

  // 2. All Library articles & resources (trilingual)
  let libRows = [];
  try {
    const res = await db.prepare('SELECT id, updated_at, created_at FROM library_items ORDER BY is_pinned DESC, id DESC LIMIT 500').all();
    libRows = res.results || [];
  } catch (_) {}

  for (const r of libRows) {
    const alts = {
      uk: `${BASE_URL}/library/${r.id}`,
      en: `${BASE_URL}/en/library/${r.id}`,
      pl: `${BASE_URL}/pl/library/${r.id}`
    };
    const lm = r.updated_at || r.created_at || '';
    entries.push(urlEntry(alts.uk, alts, 'weekly', '0.85', lm));
    entries.push(urlEntry(alts.en, alts, 'weekly', '0.85', lm));
    entries.push(urlEntry(alts.pl, alts, 'weekly', '0.85', lm));
  }

  // 3. Parish villages & hamlets (trilingual)
  let villageRows = [];
  try {
    const res = await db.prepare(`
      SELECT village, COUNT(*) AS cnt
      FROM births
      WHERE village IS NOT NULL AND TRIM(village) != ''
      GROUP BY village
      HAVING cnt >= 5
      ORDER BY cnt DESC
      LIMIT 120
    `).all();
    villageRows = res.results || [];
  } catch (_) {}

  for (const r of villageRows) {
    const cyr = r.village;
    const alts = {
      uk: `${BASE_URL}/village/${encodeURIComponent(cyr)}`,
      en: `${BASE_URL}/en/village/${encodeURIComponent(villageSlugForLang(cyr, 'en'))}`,
      pl: `${BASE_URL}/pl/village/${encodeURIComponent(villageSlugForLang(cyr, 'pl'))}`
    };
    entries.push(urlEntry(alts.uk, alts, 'monthly', '0.8'));
    entries.push(urlEntry(alts.en, alts, 'monthly', '0.8'));
    entries.push(urlEntry(alts.pl, alts, 'monthly', '0.8'));
  }

  // 4. Top 500 parish surnames (trilingual)
  let surnameRows = [];
  try {
    const res = await db.prepare(`
      SELECT surname, COUNT(*) AS cnt
      FROM births
      WHERE surname IS NOT NULL AND TRIM(surname) != ''
      GROUP BY surname
      ORDER BY cnt DESC
      LIMIT 500
    `).all();
    surnameRows = res.results || [];
  } catch (_) {}

  for (const r of surnameRows) {
    const cyr = r.surname;
    const alts = {
      uk: `${BASE_URL}/surname/${encodeURIComponent(cyr)}`,
      en: `${BASE_URL}/en/surname/${encodeURIComponent(translitUkToEn(cyr))}`,
      pl: `${BASE_URL}/pl/surname/${encodeURIComponent(translitUkToPl(cyr))}`
    };
    entries.push(urlEntry(alts.uk, alts, 'monthly', '0.7'));
    entries.push(urlEntry(alts.en, alts, 'monthly', '0.7'));
    entries.push(urlEntry(alts.pl, alts, 'monthly', '0.7'));
  }

  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${entries.join('\n')}\n</urlset>`;
  return new Response(xml, {
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': 'public, max-age=3600'
    }
  });
}
