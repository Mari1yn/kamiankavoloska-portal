// ============================================================================
// Динамічна генерація 1200x630 PNG-карток для Open Graph (Telegram, Facebook, Viber, WhatsApp)
// Маршрути:
//   /og-card/person/:id.png
//   /og-card/profile/:type/:id(/:role).png
//   /og-card/event/:type/:id.png
//   /og-card/library/:id.png
// ============================================================================
import { ImageResponse } from 'workers-og';

function escHtml(v) {
  return String(v == null ? '' : v)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function trunc(str, maxLen) {
  const s = String(str || '').trim().replace(/\s+/g, ' ');
  if (s.length <= maxLen) return s;
  return s.slice(0, maxLen - 1).trimEnd() + '…';
}

async function fetchGoogleFontTtf(family, weight, text) {
  const uniq = Array.from(new Set(String(text || '').split(''))).join('');
  const apiUrl = `https://fonts.googleapis.com/css2?family=${encodeURIComponent(family)}:wght@${weight}&text=${encodeURIComponent(uniq)}`;
  const cssRes = await fetch(apiUrl, {
    headers: {
      // Safari 5 UA повертає прямий .ttf замість .woff2 (Satori потребує TTF/OTF/WOFF)
      'User-Agent': 'Mozilla/5.0 (Macintosh; U; Intel Mac OS X 10_6_8; de-at) AppleWebKit/533.21.1 (KHTML, like Gecko) Version/5.0.5 Safari/533.21.1'
    }
  });
  if (!cssRes.ok) throw new Error(`Font CSS ${cssRes.status}`);
  const css = await cssRes.text();
  const match = css.match(/src:\s*url\(([^)]+)\)\s*format\(['"]?(?:truetype|opentype)['"]?\)/i)
    || css.match(/url\((https:\/\/fonts\.gstatic\.com\/[^)]+\.ttf)\)/i);
  if (!match || !match[1]) throw new Error('Font URL not found');
  const fontRes = await fetch(match[1].replace(/['"]/g, ''));
  if (!fontRes.ok) throw new Error(`Font TTF ${fontRes.status}`);
  return await fontRes.arrayBuffer();
}

const THEMES = {
  marriage: { accent: '#8A2B36', badgeBg: '#F7E9EB', badgeBorder: '#D7B0B5', badgeText: '#8A2B36', fallback: '/og/marriage.png' },
  birth:    { accent: '#2F5D50', badgeBg: '#E7F1EE', badgeBorder: '#AFCBC2', badgeText: '#2F5D50', fallback: '/og/birth.png' },
  death:    { accent: '#3B342E', badgeBg: '#EAE4D7', badgeBorder: '#C8BFA9', badgeText: '#2A241E', fallback: '/og/death.png' },
  person:   { accent: '#8A2B36', badgeBg: '#FBF3E2', badgeBorder: '#DFC79A', badgeText: '#8F621B', fallback: '/og/person.png' },
  library:  { accent: '#8F621B', badgeBg: '#FBF3E2', badgeBorder: '#DFC79A', badgeText: '#8F621B', fallback: '/og/library.png' }
};

function buildCardHtml({ themeKey, badge, headlineLine1, headlineLine2, detailLine1, detailLine2 }) {
  const t = THEMES[themeKey] || THEMES.person;
  const titleSize = (headlineLine1.length > 28 || (headlineLine2 && headlineLine2.length > 28)) ? 46 : 56;
  return `
    <div style="display:flex;flex-direction:column;width:1200px;height:630px;background:#F8F5EE;padding:24px;box-sizing:border-box;font-family:'Inter',sans-serif;">
      <div style="display:flex;flex-direction:column;flex:1;width:100%;height:100%;border:3px solid ${t.accent};background:#FAF7F0;position:relative;padding:8px;box-sizing:border-box;">
        <div style="display:flex;flex-direction:column;flex:1;width:100%;height:100%;border:1px solid #DDD2BE;align-items:center;justify-content:space-between;padding:34px 54px 30px;box-sizing:border-box;">
          <div style="display:flex;flex-direction:column;align-items:center;">
            <div style="display:flex;font-size:16px;font-weight:600;letter-spacing:3px;color:#6E6356;text-transform:uppercase;">
              ГЕНЕАЛОГІЧНИЙ ПОРТАЛ · КАМ'ЯНКА ВОЛОСЬКА · 1784–1938
            </div>
            <div style="display:flex;margin-top:20px;padding:8px 24px;border-radius:999px;background:${t.badgeBg};border:1.5px solid ${t.badgeBorder};color:${t.badgeText};font-size:18px;font-weight:700;letter-spacing:1.2px;">
              ${escHtml(badge)}
            </div>
          </div>

          <div style="display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;max-width:1040px;">
            <div style="display:flex;font-family:'Playfair Display',serif;font-size:${titleSize}px;font-weight:700;color:#2A241E;line-height:1.18;text-align:center;">
              ${escHtml(headlineLine1)}
            </div>
            ${headlineLine2 ? `
              <div style="display:flex;font-family:'Playfair Display',serif;font-size:${titleSize}px;font-weight:700;color:${t.accent};line-height:1.18;margin-top:4px;text-align:center;">
                ${escHtml(headlineLine2)}
              </div>
            ` : ''}
            <div style="display:flex;width:140px;height:2px;background:#D6C3A0;margin-top:22px;margin-bottom:20px;"></div>
            ${detailLine1 ? `
              <div style="display:flex;font-size:23px;font-weight:600;color:#3E352D;line-height:1.35;text-align:center;">
                ${escHtml(detailLine1)}
              </div>
            ` : ''}
            ${detailLine2 ? `
              <div style="display:flex;font-size:19px;font-weight:400;color:#6E6356;line-height:1.35;margin-top:8px;text-align:center;">
                ${escHtml(detailLine2)}
              </div>
            ` : ''}
          </div>

          <div style="display:flex;align-items:center;justify-content:center;padding:10px 30px;border-radius:14px;background:#F1ECE1;border:1px solid #E2D9C8;color:#7A2E2E;font-size:17px;font-weight:700;letter-spacing:0.3px;">
            kamiankavoloska.org  ·  71 860+ архівних записів  ·  Вільний доступ
          </div>
        </div>
      </div>
    </div>
  `;
}

export async function onRequest(context) {
  const { request, env, params } = context;
  const db = env.DB;
  const url = new URL(request.url);
  const segs = (Array.isArray(params.path) ? params.path : String(params.path || '').split('/').filter(Boolean))
    .map(s => decodeURIComponent(s));

  if (segs.length > 0) {
    segs[segs.length - 1] = segs[segs.length - 1].replace(/\.png$/i, '');
  }

  const kind = (segs[0] || '').toLowerCase();
  let themeKey = 'person';
  let badge = "КАМ'ЯНКА ВОЛОСЬКА · АРХІВ";
  let headlineLine1 = "Кам'янка Волоська";
  let headlineLine2 = '';
  let detailLine1 = 'Відкритий архів метричних книг (1784–1938)';
  let detailLine2 = 'Народження · Шлюби · Смерті · Цвинтарі';

  try {
    if (kind === 'person' && segs[1]) {
      const id = segs[1];
      themeKey = 'person';
      const b = await db.prepare('SELECT id, name, surname, birth_date, year, village, house, father_name, mother_name, mother_maiden, book, page FROM births WHERE id = ?').bind(id).first();
      if (b) {
        const yr = b.birth_date || (b.year ? `${b.year} р.` : '');
        badge = `КАРТКА ПРЕДКА${yr ? ` · НАР. ${yr}` : ''}`;
        headlineLine1 = trunc(`${b.name || ''} ${b.surname || ''}`.trim() || `Особа #${id}`, 42);
        const p1 = [];
        if (b.village) p1.push(`${b.village}${b.house ? `, буд. №${b.house}` : ''}`);
        if (b.father_name || b.mother_name) {
          p1.push(`Батьки: ${b.father_name || '—'} і ${b.mother_name || '—'}${b.mother_maiden ? ` (${b.mother_maiden})` : ''}`);
        }
        detailLine1 = trunc(p1.join(' · '), 78);
        detailLine2 = b.book ? `Кн. ${b.book}${b.page ? `, стор. ${b.page}` : ''} · Код #${b.id}` : `Код запису #${b.id}`;
      }
    } else if (kind === 'profile' && segs[1] && segs[2]) {
      const pType = segs[1].toLowerCase();
      const id = segs[2];
      const role = segs[3] || '';
      themeKey = 'person';
      if (pType === 'marriage') {
        themeKey = 'marriage';
        const m = await db.prepare('SELECT id, marriage_date, year, groom_name, groom_surname, bride_name, bride_surname, groom_village, bride_village, book, page FROM marriages WHERE id = ?').bind(id).first();
        if (m) {
          badge = `КАРТКА ПРЕДКА · ШЛЮБ ${m.marriage_date || m.year || ''}`.trim();
          headlineLine1 = trunc(role === 'bride' ? `${m.bride_name} ${m.bride_surname}` : `${m.groom_name} ${m.groom_surname}`, 42);
          detailLine1 = trunc(`Шлюб із: ${role === 'bride' ? `${m.groom_name} ${m.groom_surname}` : `${m.bride_name} ${m.bride_surname}`}`, 76);
          detailLine2 = trunc(`${m.groom_village || m.bride_village || "Кам'янка Волоська"}${m.book ? ` · Кн. ${m.book}${m.page ? `, стор. ${m.page}` : ''}` : ''}`, 76);
        }
      } else if (pType === 'death') {
        themeKey = 'death';
        const d = await db.prepare('SELECT id, name, surname, death_date, year, age, village, house, book, page FROM deaths WHERE id = ?').bind(id).first();
        if (d) {
          badge = `КАРТКА ПРЕДКА · ПОМ. ${d.death_date || d.year || '?'}`;
          headlineLine1 = trunc(`${d.name || ''} ${d.surname || ''}`.trim(), 42);
          detailLine1 = trunc([d.village ? `${d.village}${d.house ? `, буд. №${d.house}` : ''}` : '', d.age ? `Вік: ${d.age}` : ''].filter(Boolean).join(' · '), 76);
          detailLine2 = d.book ? `Кн. ${d.book}${d.page ? `, стор. ${d.page}` : ''} · Запис #${d.id}` : `Запис про смерть #${d.id}`;
        }
      } else if (pType === 'grave') {
        const g = await db.prepare('SELECT row_id, surname, name, patronymic, birth_date, death_date, cemetery FROM graves WHERE row_id = ?').bind(id).first();
        if (g) {
          badge = `ПАМ'ЯТНИК · ЦВИНТАР ${String(g.cemetery || '').toUpperCase()}`.trim();
          headlineLine1 = trunc(`${g.name || ''} ${g.surname || ''} ${g.patronymic || ''}`.trim(), 42);
          detailLine1 = `Дати на пам'ятнику: ${g.birth_date || '?'} — ${g.death_date || '?'}`;
          detailLine2 = `Цвинтар: ${g.cemetery || "Кам'янка Волоська"}`;
        }
      }
    } else if (kind === 'event' && segs[1] && segs[2]) {
      const evType = segs[1].toLowerCase();
      const id = segs[2];
      if (evType === 'birth') {
        themeKey = 'birth';
        const b = await db.prepare('SELECT id, name, surname, birth_date, year, village, house, father_name, mother_name, mother_maiden, book, page FROM births WHERE id = ?').bind(id).first();
        if (b) {
          const dt = b.birth_date || (b.year ? `${b.year} р.` : '');
          badge = `ПОДІЯ: НАРОДЖЕННЯ${dt ? ` · ${dt}` : ''}`;
          headlineLine1 = trunc(`${b.name || ''} ${b.surname || ''}`.trim(), 42);
          const p1 = [];
          if (b.village) p1.push(`${b.village}${b.house ? `, буд. №${b.house}` : ''}`);
          if (b.father_name || b.mother_name) p1.push(`Батьки: ${b.father_name || '—'} і ${b.mother_name || '—'}${b.mother_maiden ? ` (${b.mother_maiden})` : ''}`);
          detailLine1 = trunc(p1.join(' · '), 78);
          detailLine2 = b.book ? `Кн. ${b.book}${b.page ? `, стор. ${b.page}` : ''} · Код #${b.id}` : `Код запису #${b.id}`;
        }
      } else if (evType === 'marriage') {
        themeKey = 'marriage';
        const m = await db.prepare('SELECT id, marriage_date, year, groom_name, groom_surname, groom_village, bride_name, bride_surname, bride_village, witnesses, book, page FROM marriages WHERE id = ?').bind(id).first();
        if (m) {
          const dt = m.marriage_date || (m.year ? `${m.year} р.` : '');
          badge = `ПОДІЯ: ОДРУЖЕННЯ${dt ? ` · ${dt}` : ''}`;
          headlineLine1 = trunc(`${m.groom_name || ''} ${m.groom_surname || ''}`.trim(), 38);
          headlineLine2 = trunc(`+ ${m.bride_name || ''} ${m.bride_surname || ''}`.trim(), 38);
          const vills = [m.groom_village, m.bride_village].filter((v, i, a) => v && a.indexOf(v) === i).join(' / ');
          const p1 = [];
          if (vills) p1.push(vills);
          if (m.witnesses) p1.push(`Свідки: ${m.witnesses}`);
          detailLine1 = trunc(p1.join(' · '), 80);
          detailLine2 = m.book ? `Кн. ${m.book}${m.page ? `, стор. ${m.page}` : ''} · Запис шлюбу #${m.id}` : `Запис шлюбу #${m.id}`;
        }
      } else if (evType === 'death') {
        themeKey = 'death';
        const d = await db.prepare('SELECT id, name, surname, death_date, year, age, village, house, book, page, note FROM deaths WHERE id = ?').bind(id).first();
        if (d) {
          const dt = d.death_date || (d.year ? `${d.year} р.` : '');
          badge = `ПОДІЯ: СМЕРТЬ${dt ? ` · ${dt}` : ''}`;
          headlineLine1 = trunc(`${d.name || ''} ${d.surname || ''}`.trim(), 42);
          const p1 = [];
          if (d.village) p1.push(`${d.village}${d.house ? `, буд. №${d.house}` : ''}`);
          if (d.age) p1.push(`Вік: ${d.age}`);
          detailLine1 = trunc(p1.join(' · '), 78);
          detailLine2 = trunc([d.book ? `Кн. ${d.book}${d.page ? `, стор. ${d.page}` : ''}` : '', d.note || ''].filter(Boolean).join(' · '), 80);
        }
      }
    } else if (kind === 'library' && segs[1]) {
      const id = parseInt(segs[1], 10);
      themeKey = 'library';
      if (id > 0) {
        const it = await db.prepare('SELECT id, title, subtitle, years, description FROM library_items WHERE id = ?').bind(id).first();
        if (it) {
          badge = `БІБЛІОТЕКА ДЖЕРЕЛ${it.years ? ` · ${it.years}` : ''}`;
          headlineLine1 = trunc(it.title || 'Архівний матеріал', 46);
          detailLine1 = trunc(it.subtitle || it.description || '', 82);
          detailLine2 = it.subtitle && it.description ? trunc(it.description, 82) : "Архівні матеріали та статті · Кам'янка Волоська";
        }
      }
    }

    const html = buildCardHtml({ themeKey, badge, headlineLine1, headlineLine2, detailLine1, detailLine2 });
    const serifChars = `${headlineLine1} ${headlineLine2}`;
    const sansChars = `ГЕНЕАЛОГІЧНИЙ ПОРТАЛ · КАМ'ЯНКА ВОЛОСЬКА · 1784–1938 ${badge} ${detailLine1} ${detailLine2} kamiankavoloska.org 71 860+ архівних записів Вільний доступ`;

    const [playfairBold, interRegular, interBold] = await Promise.all([
      fetchGoogleFontTtf('Playfair Display', 700, serifChars),
      fetchGoogleFontTtf('Inter', 400, sansChars),
      fetchGoogleFontTtf('Inter', 700, sansChars)
    ]);

    const res = new ImageResponse(html, {
      width: 1200,
      height: 630,
      fonts: [
        { name: 'Playfair Display', data: playfairBold, weight: 700, style: 'normal' },
        { name: 'Inter', data: interRegular, weight: 400, style: 'normal' },
        { name: 'Inter', data: interBold, weight: 600, style: 'normal' },
        { name: 'Inter', data: interBold, weight: 700, style: 'normal' }
      ]
    });

    const headers = new Headers(res.headers);
    headers.set('Content-Type', 'image/png');
    headers.set('Cache-Control', 'public, max-age=86400, s-maxage=604800');
    return new Response(res.body, { status: 200, headers });
  } catch (_) {
    // Запасний варіант — статичний архівний банер, щоб соцмережі ніколи не отримали помилку
    const fb = (THEMES[themeKey] || THEMES.person).fallback;
    return Response.redirect(`${url.origin}${fb}`, 302);
  }
}
