function escHtml(s) {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export async function onRequestGet({ params, env }) {
  const rawSlug = decodeURIComponent(String(params.slug || '')).trim();
  if (!rawSlug) {
    return Response.redirect('https://kamiankavoloska.org/#/surname', 302);
  }
  const db = env.DB;
  let bCnt = 0, mCnt = 0, dCnt = 0, minY = null, maxY = null, villages = [];
  try {
    const [bRes, mRes, dRes, vRes] = await Promise.all([
      db.prepare('SELECT COUNT(*) AS c, MIN(year) AS miny, MAX(year) AS maxy FROM births WHERE LOWER(surname) = LOWER(?)').bind(rawSlug).first(),
      db.prepare('SELECT COUNT(*) AS c FROM marriages WHERE LOWER(groom_surname) = LOWER(?) OR LOWER(bride_surname) = LOWER(?)').bind(rawSlug, rawSlug).first(),
      db.prepare('SELECT COUNT(*) AS c FROM deaths WHERE LOWER(surname) = LOWER(?)').bind(rawSlug).first(),
      db.prepare('SELECT village, COUNT(*) AS c FROM births WHERE LOWER(surname) = LOWER(?) AND village IS NOT NULL GROUP BY village ORDER BY c DESC LIMIT 5').bind(rawSlug).all()
    ]);
    bCnt = Number(bRes?.c || 0);
    mCnt = Number(mRes?.c || 0);
    dCnt = Number(dRes?.c || 0);
    minY = bRes?.miny || null;
    maxY = bRes?.maxy || null;
    villages = (vRes?.results || []).map(v => v.village);
  } catch {}

  const total = bCnt + mCnt + dCnt;
  const period = (minY && maxY) ? `${minY}–${maxY}` : '1784–1938';
  const vList = villages.length ? ` Присілки: ${villages.join(', ')}.` : '';
  const title = `Рід ${rawSlug} — Кам’янка Волоська (${period}) | kamiankavoloska.org`;
  const desc = `Генеалогічна сторінка прізвища ${rawSlug} у парафії Кам’янка Волоська: ${total} архівних записів (${bCnt} народжень, ${mCnt} шлюбів, ${dCnt} смертей) за ${period} рр.${vList}`;
  const spaUrl = `https://kamiankavoloska.org/#/surname/${encodeURIComponent(rawSlug)}`;
  const canonicalUrl = `https://kamiankavoloska.org/surname/${encodeURIComponent(rawSlug)}`;

  const html = `<!DOCTYPE html>
<html lang="uk">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escHtml(title)}</title>
  <meta name="description" content="${escHtml(desc)}" />
  <link rel="canonical" href="${escHtml(canonicalUrl)}" />
  <meta property="og:type" content="article" />
  <meta property="og:title" content="${escHtml(title)}" />
  <meta property="og:description" content="${escHtml(desc)}" />
  <meta property="og:url" content="${escHtml(canonicalUrl)}" />
  <meta http-equiv="refresh" content="0;url=${escHtml(spaUrl)}" />
</head>
<body style="font-family:sans-serif;background:#FAF8F4;color:#1E242B;padding:2rem;max-width:720px;margin:auto">
  <h1>${escHtml(title)}</h1>
  <p>${escHtml(desc)}</p>
  <p><a href="${escHtml(spaUrl)}">Відкрити інтерактивну сторінку роду →</a></p>
  <script>window.location.replace(${JSON.stringify(spaUrl)});</script>
</body>
</html>`;

  return new Response(html, {
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'public, max-age=1800' }
  });
}
