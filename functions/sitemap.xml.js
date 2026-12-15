export async function onRequestGet({ env }) {
  const db = env.DB;
  const base = 'https://kamiankavoloska.org';
  const staticPaths = ['', '/#/villages', '/#/library', '/#/about', '/#/surname'];
  let surnameRows = [];
  try {
    const res = await db.prepare(`
      SELECT surname, COUNT(*) AS cnt
      FROM births
      WHERE surname IS NOT NULL AND TRIM(surname) != ''
      GROUP BY surname
      ORDER BY cnt DESC
      LIMIT 300
    `).all();
    surnameRows = res.results || [];
  } catch {}

  const urls = [
    ...staticPaths.map(p => `<url><loc>${base}${p}</loc><changefreq>weekly</changefreq><priority>0.8</priority></url>`),
    ...surnameRows.map(r => `<url><loc>${base}/surname/${encodeURIComponent(r.surname)}</loc><changefreq>monthly</changefreq><priority>0.7</priority></url>`)
  ];

  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>`;
  return new Response(xml, {
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': 'public, max-age=3600'
    }
  });
}
