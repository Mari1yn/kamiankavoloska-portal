// ============================================================================
// Динамічні Open Graph прев'ю для соцмереж (Facebook, Telegram, Viber, WhatsApp)
// Маршрути:
//   /s/person/:id
//   /s/profile/:type/:id(/:role)
//   /s/event/:type/:id
//   /s/library/:id
// ============================================================================

function escHtml(v) {
  return String(v == null ? '' : v)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildHtml({ title, description, imageUrl, canonicalUrl, targetHash }) {
  const safeTitle = escHtml(title);
  const safeDesc = escHtml(description);
  const safeImg = escHtml(imageUrl);
  const safeCan = escHtml(canonicalUrl);
  const redirectUrl = `/${targetHash}`;
  return `<!DOCTYPE html>
<html lang="uk">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${safeTitle}</title>
  <meta name="description" content="${safeDesc}" />
  <link rel="canonical" href="${safeCan}" />
  <meta property="og:type" content="article" />
  <meta property="og:site_name" content="Кам'янка Волоська — Генеалогічний портал" />
  <meta property="og:locale" content="uk_UA" />
  <meta property="og:url" content="${safeCan}" />
  <meta property="og:title" content="${safeTitle}" />
  <meta property="og:description" content="${safeDesc}" />
  <meta property="og:image" content="${safeImg}" />
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="${safeTitle}" />
  <meta name="twitter:description" content="${safeDesc}" />
  <meta name="twitter:image" content="${safeImg}" />
  <meta http-equiv="refresh" content="0;url=${escHtml(redirectUrl)}" />
  <style>
    body { font-family: Georgia, serif; background: #FAF6F0; color: #2C241E; display: flex; align-items: center; justify-content: center; min-height: 100vh; margin: 0; padding: 24px; text-align: center; }
    .box { max-width: 520px; background: #fff; border: 1px solid #E5DCCB; border-radius: 18px; padding: 28px 24px; box-shadow: 0 4px 20px rgba(44,36,30,.06); }
    a { display: inline-block; margin-top: 14px; padding: 10px 18px; border-radius: 10px; background: #7A2E2E; color: #fff; text-decoration: none; font-family: system-ui, sans-serif; font-size: 13px; font-weight: 600; }
  </style>
</head>
<body>
  <div class="box">
    <h1 style="margin:0 0 8px;font-size:22px;">${safeTitle}</h1>
    <p style="margin:0;color:#6E6257;font-family:system-ui,sans-serif;font-size:14px;line-height:1.5;">${safeDesc}</p>
    <a href="${escHtml(redirectUrl)}">Відкрити на kamiankavoloska.org →</a>
  </div>
  <script>window.location.replace(${JSON.stringify(redirectUrl)});</script>
</body>
</html>`;
}

export async function onRequest(context) {
  const { request, env, params } = context;
  const db = env.DB;
  const url = new URL(request.url);
  const origin = url.origin;
  const segs = Array.isArray(params.path)
    ? params.path.map(s => decodeURIComponent(s))
    : String(params.path || '').split('/').filter(Boolean).map(s => decodeURIComponent(s));

  let title = "Кам'янка Волоська — Генеалогічний портал (1784–1938)";
  let description = "Відкритий архів метричних книг народжень, шлюбів, смертей та цвинтарів парафії Кам'янка Волоська.";
  let ogImg = `${origin}/og/person.png`;
  let targetHash = '#/';

  try {
    const kind = (segs[0] || '').toLowerCase();

    if (kind === 'person' && segs[1]) {
      const id = segs[1];
      targetHash = `#/person/${encodeURIComponent(id)}`;
      ogImg = `${origin}/og-card/person/${encodeURIComponent(id)}.png?v=15`;
      const b = await db.prepare('SELECT id, name, surname, birth_date, year, village, house, father_name, mother_name, mother_maiden, book, page FROM births WHERE id = ?').bind(id).first();
      if (b) {
        const fullName = `${b.name || ''} ${b.surname || ''}`.trim() || `Особа #${id}`;
        const yr = b.birth_date || (b.year ? `${b.year} р.` : '');
        title = `${fullName}${yr ? ` (${yr})` : ''} — Кам'янка Волоська`;
        const parts = [];
        if (b.village) parts.push(`${b.village}${b.house ? `, буд. №${b.house}` : ''}`);
        if (b.father_name || b.mother_name) {
          parts.push(`Батьки: ${b.father_name || '—'} і ${b.mother_name || '—'}${b.mother_maiden ? ` (${b.mother_maiden})` : ''}`);
        }
        if (b.book) parts.push(`Кн. ${b.book}${b.page ? `, стор. ${b.page}` : ''}`);
        description = parts.join(' · ') || description;
      }
    } else if (kind === 'profile' && segs[1] && segs[2]) {
      const pType = segs[1].toLowerCase();
      const id = segs[2];
      const role = segs[3] || '';
      targetHash = `#/profile/${encodeURIComponent(pType)}/${encodeURIComponent(id)}${role ? '/' + encodeURIComponent(role) : ''}`;
      ogImg = `${origin}/og-card/profile/${encodeURIComponent(pType)}/${encodeURIComponent(id)}${role ? '/' + encodeURIComponent(role) : ''}.png?v=15`;
      if (pType === 'marriage') {
        const m = await db.prepare('SELECT id, marriage_date, year, groom_name, groom_surname, bride_name, bride_surname, groom_village, bride_village FROM marriages WHERE id = ?').bind(id).first();
        if (m) {
          const who = role === 'bride' ? `${m.bride_name} ${m.bride_surname}` : `${m.groom_name} ${m.groom_surname}`;
          title = `${who.trim()} — Кам'янка Волоська`;
          description = `Шлюб ${m.marriage_date || m.year || ''} · ${m.groom_name} ${m.groom_surname} + ${m.bride_name} ${m.bride_surname} (${m.groom_village || m.bride_village || "Кам'янка Волоська"})`;
        }
      } else if (pType === 'death') {
        const d = await db.prepare('SELECT id, name, surname, death_date, year, age, village FROM deaths WHERE id = ?').bind(id).first();
        if (d) {
          title = `${d.name} ${d.surname} (пом. ${d.death_date || d.year || '?'}) — Кам'янка Волоська`;
          description = `${d.village || "Кам'янка Волоська"}${d.age ? ` · вік: ${d.age}` : ''} · Метричний запис про смерть #${d.id}`;
        }
      } else if (pType === 'grave') {
        const g = await db.prepare('SELECT row_id, surname, name, patronymic, birth_date, death_date, cemetery FROM graves WHERE row_id = ?').bind(id).first();
        if (g) {
          title = `${g.name} ${g.surname} ${g.patronymic || ''}`.trim() + " — Пам'ятник · Кам'янка Волоська";
          description = `Цвинтар: ${g.cemetery || '—'} · Дати: ${g.birth_date || '?'} — ${g.death_date || '?'}`;
        }
      }
    } else if (kind === 'event' && segs[1] && segs[2]) {
      const evType = segs[1].toLowerCase();
      const id = segs[2];
      targetHash = `#/event/${encodeURIComponent(evType)}/${encodeURIComponent(id)}`;
      if (evType === 'birth') {
        ogImg = `${origin}/og-card/event/birth/${encodeURIComponent(id)}.png?v=15`;
        const b = await db.prepare('SELECT id, name, surname, birth_date, year, village, house, father_name, mother_name, mother_maiden, book, page FROM births WHERE id = ?').bind(id).first();
        if (b) {
          title = `Народження: ${b.name} ${b.surname} (${b.birth_date || b.year || '?'}) — Кам'янка Волоська`;
          const parts = [];
          if (b.village) parts.push(`${b.village}${b.house ? `, буд. №${b.house}` : ''}`);
          if (b.father_name || b.mother_name) parts.push(`Батьки: ${b.father_name || '—'} та ${b.mother_name || '—'}${b.mother_maiden ? ` (${b.mother_maiden})` : ''}`);
          if (b.book) parts.push(`Кн. ${b.book}${b.page ? `, стор. ${b.page}` : ''}`);
          description = parts.join(' · ');
        }
      } else if (evType === 'marriage') {
        ogImg = `${origin}/og-card/event/marriage/${encodeURIComponent(id)}.png?v=15`;
        const m = await db.prepare('SELECT id, marriage_date, year, groom_name, groom_surname, groom_age, groom_village, bride_name, bride_surname, bride_age, bride_village, witnesses, book, page FROM marriages WHERE id = ?').bind(id).first();
        if (m) {
          title = `Шлюб: ${m.groom_name} ${m.groom_surname} + ${m.bride_name} ${m.bride_surname} (${m.marriage_date || m.year || '?'})`;
          const parts = [];
          const vills = [m.groom_village, m.bride_village].filter((v, i, a) => v && a.indexOf(v) === i).join(' / ');
          if (vills) parts.push(vills);
          if (m.witnesses) parts.push(`Свідки: ${m.witnesses}`);
          if (m.book) parts.push(`Кн. ${m.book}${m.page ? `, стор. ${m.page}` : ''}`);
          description = parts.join(' · ');
        }
      } else if (evType === 'civil-marriage' || evType === 'civil_marriage') {
        targetHash = `#/event/civil-marriage/${encodeURIComponent(id)}`;
        const cm = await db.prepare('SELECT id, archive_ref, act_no, marriage_date, year, village, groom_name, groom_surname_before, groom_father, bride_name, bride_surname_before, bride_father FROM civil_marriages WHERE UPPER(id) = UPPER(?)').bind(id).first().catch(() => null);
        if (cm) {
          title = `Шлюб (ДАЛО · РАЦС): ${cm.groom_name} ${cm.groom_surname_before} + ${cm.bride_name} ${cm.bride_surname_before} (${cm.marriage_date || cm.year || '?'})`;
          description = `${cm.archive_ref || 'ДАЛО Р-3321-21-3'}, акт №${cm.act_no || '—'} · ${cm.village || "Кам'янка Волоська"} · Батьки: ${cm.groom_father || '—'} / ${cm.bride_father || '—'}`;
        }
      } else if (evType === 'civil-death' || evType === 'civil_death') {
        targetHash = `#/event/civil-death/${encodeURIComponent(id)}`;
        const cd = await db.prepare('SELECT id, archive_ref, act_no, death_date, year, village, first_name, surname, father_name, age_text, cause_of_death FROM civil_deaths WHERE UPPER(id) = UPPER(?)').bind(id).first().catch(() => null);
        if (cd) {
          title = `Смерть (ДАЛО · РАЦС): ${cd.first_name} ${cd.surname} (${cd.death_date || cd.year || '?'}) — Кам'янка Волоська`;
          const parts = [
            `${cd.archive_ref || 'ДАЛО Р-3321-21-26'}, акт №${cd.act_no || '—'}`,
            cd.village || "Кам'янка Волоська",
            cd.age_text ? `вік: ${cd.age_text}` : '',
            cd.cause_of_death ? `причина: ${cd.cause_of_death}` : ''
          ].filter(Boolean);
          description = parts.join(' · ');
        }
      } else if (evType === 'death') {
        ogImg = `${origin}/og-card/event/death/${encodeURIComponent(id)}.png?v=15`;
        const d = await db.prepare('SELECT id, name, surname, death_date, year, age, village, house, book, page, note FROM deaths WHERE id = ?').bind(id).first();
        if (d) {
          title = `Смерть: ${d.name} ${d.surname} (${d.death_date || d.year || '?'}) — Кам'янка Волоська`;
          const parts = [];
          if (d.village) parts.push(`${d.village}${d.house ? `, буд. №${d.house}` : ''}`);
          if (d.age) parts.push(`Вік: ${d.age}`);
          if (d.book) parts.push(`Кн. ${d.book}${d.page ? `, стор. ${d.page}` : ''}`);
          if (d.note) parts.push(String(d.note).slice(0, 120));
          description = parts.join(' · ');
        }
      }
    } else if (kind === 'library' && segs[1]) {
      const id = parseInt(segs[1], 10);
      targetHash = `#/library/${id}`;
      ogImg = `${origin}/og-card/library/${id}.png?v=15`;
      if (id > 0) {
        const it = await db.prepare('SELECT id, title, subtitle, years, description FROM library_items WHERE id = ?').bind(id).first();
        if (it) {
          title = `${it.title}${it.years ? ` (${it.years})` : ''} — Бібліотека Кам'янки Волоської`;
          description = [it.subtitle, it.description].filter(Boolean).join(' · ').slice(0, 260) || description;
        }
      }
    }
  } catch (_) {}

  const html = buildHtml({
    title,
    description,
    imageUrl: ogImg,
    canonicalUrl: url.href,
    targetHash
  });

  return new Response(html, {
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'public, max-age=300'
    }
  });
}
