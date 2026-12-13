/**
 * Cloudflare Pages Functions API для kamiankavoloska.org
 * Автоматично підхоплює D1 базу через env.DB
 */

const JSON_HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'public, max-age=60'
};

function jsonResp(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: JSON_HEADERS });
}

function buildFtsQuery(raw) {
  const tokens = String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/["'*^():{}\[\]]+/g, ' ')
    .split(/\s+/)
    .filter(t => t.length > 0);
  if (!tokens.length) return '';
  return tokens.map(t => `"${t}"*`).join(' AND ');
}

function splitIds(str) {
  if (!str) return [];
  return String(str).split(',').map(s => s.trim()).filter(Boolean);
}

export async function onRequest(context) {
  const { request, env } = context;
  const db = env.DB;
  if (!db) {
    return jsonResp({ error: 'Базу D1 (binding: DB) ще не підключено в налаштуваннях Cloudflare Pages.' }, 500);
  }

  const url = new URL(request.url);
  const path = url.pathname.replace(/^\/api\/?/, '').replace(/\/$/, '');

  try {
    // 1. GET /api/stats
    if (path === 'stats') {
      const row = await db.prepare('SELECT value_json FROM portal_stats WHERE key = ?').bind('main').first();
      const stats = row ? JSON.parse(row.value_json) : null;
      const featuredRes = await db.prepare(`
        SELECT b.id, b.name, b.surname, b.birth_date, b.year, b.village, b.house, b.death_ids,
               (SELECT d.death_date FROM deaths d WHERE d.id = TRIM(SUBSTR(b.death_ids || ',', 1, INSTR(b.death_ids || ',', ',') - 1)) LIMIT 1) AS death_date
        FROM births b
        WHERE b.marriage_ids != '' AND b.death_ids != '' AND b.grave_ids != ''
        LIMIT 4
      `).all();
      return jsonResp({ stats, featured: featuredRes.results || [] });
    }

    // 2. GET /api/search?q=...
    if (path === 'search') {
      const q = (url.searchParams.get('q') || '').trim();
      const fts = buildFtsQuery(q);
      if (!fts) {
        const [b, m, d, g] = await Promise.all([
          db.prepare('SELECT id, name, surname, birth_date, year, village, house, father_name, mother_name, mother_maiden, marriage_ids, death_ids, grave_ids FROM births LIMIT 12').all(),
          db.prepare('SELECT id, marriage_date, year, groom_name, groom_surname, bride_name, bride_surname, groom_village, bride_village, book FROM marriages LIMIT 8').all(),
          db.prepare('SELECT id, name, surname, death_date, year, village, age, birth_ids FROM deaths LIMIT 8').all(),
          db.prepare('SELECT row_id, id, surname, name, patronymic, cemetery, photo_file, birth_ids FROM graves LIMIT 8').all()
        ]);
        return jsonResp({ births: b.results, marriages: m.results, deaths: d.results, graves: g.results });
      }

      const [b, m, d, g] = await Promise.all([
        db.prepare(`
          SELECT b.id, b.name, b.surname, b.birth_date, b.year, b.village, b.house, b.father_name, b.mother_name, b.mother_maiden, b.marriage_ids, b.death_ids, b.grave_ids
          FROM births_fts f JOIN births b ON b.id = f.id
          WHERE births_fts MATCH ? LIMIT 30
        `).bind(fts).all(),
        db.prepare(`
          SELECT m.id, m.marriage_date, m.year, m.groom_name, m.groom_surname, m.bride_name, m.bride_surname, m.groom_village, m.bride_village, m.book
          FROM marriages_fts f JOIN marriages m ON m.id = f.id
          WHERE marriages_fts MATCH ? LIMIT 25
        `).bind(fts).all(),
        db.prepare(`
          SELECT d.id, d.name, d.surname, d.death_date, d.year, d.village, d.age, d.birth_ids
          FROM deaths_fts f JOIN deaths d ON d.id = f.id
          WHERE deaths_fts MATCH ? LIMIT 25
        `).bind(fts).all(),
        db.prepare(`
          SELECT g.row_id, g.id, g.surname, g.name, g.patronymic, g.cemetery, g.photo_file, g.birth_ids
          FROM graves_fts f JOIN graves g ON g.row_id = f.row_id
          WHERE graves_fts MATCH ? LIMIT 25
        `).bind(fts).all()
      ]);

      return jsonResp({
        births: b.results || [],
        marriages: m.results || [],
        deaths: d.results || [],
        graves: g.results || []
      });
    }

    // 3. GET /api/births | /api/marriages | /api/deaths | /api/graves
    if (['births', 'marriages', 'deaths', 'graves'].includes(path)) {
      const q = (url.searchParams.get('q') || '').trim();
      const fts = buildFtsQuery(q);
      const village = (url.searchParams.get('village') || '').trim();
      const yFrom = parseInt(url.searchParams.get('yFrom') || '', 10);
      const yTo = parseInt(url.searchParams.get('yTo') || '', 10);
      const linkedOnly = url.searchParams.get('linkedOnly') === '1';
      const page = Math.max(1, parseInt(url.searchParams.get('page') || '1', 10));
      const pageSize = 25;
      const offset = (page - 1) * pageSize;

      const conds = [];
      const binds = [];

      let fromClause = path === 'graves' ? 'graves t' : `${path} t`;
      if (fts) {
        const joinKey = path === 'graves' ? 'row_id' : 'id';
        fromClause = `${path}_fts f JOIN ${path} t ON t.${joinKey} = f.${joinKey}`;
        conds.push(`${path}_fts MATCH ?`);
        binds.push(fts);
      }

      if (village) {
        if (path === 'marriages') {
          conds.push('(t.groom_village = ? OR t.bride_village = ?)');
          binds.push(village, village);
        } else if (path === 'graves') {
          conds.push('t.cemetery = ?');
          binds.push(village);
        } else {
          conds.push('t.village = ?');
          binds.push(village);
        }
      }
      if (!Number.isNaN(yFrom) && path !== 'graves') {
        conds.push('t.year >= ?');
        binds.push(yFrom);
      }
      if (!Number.isNaN(yTo) && path !== 'graves') {
        conds.push('t.year <= ?');
        binds.push(yTo);
      }
      if (linkedOnly) {
        if (path === 'births') conds.push("(t.marriage_ids != '' OR t.death_ids != '' OR t.grave_ids != '')");
        else if (path === 'marriages') conds.push("(t.groom_birth_id != '' OR t.bride_birth_id != '')");
        else if (path === 'deaths') conds.push("t.birth_ids != ''");
        else if (path === 'graves') conds.push("(t.birth_ids != '' OR t.death_ids != '' OR t.marriage_ids != '')");
      }

      const whereSql = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
      const orderSql = path === 'graves' ? 'ORDER BY t.row_id ASC' : 'ORDER BY t.year ASC, t.id ASC';

      const countRow = await db.prepare(`SELECT COUNT(*) AS cnt FROM ${fromClause} ${whereSql}`).bind(...binds).first();
      const rowsRes = await db.prepare(`SELECT t.* FROM ${fromClause} ${whereSql} ${orderSql} LIMIT ? OFFSET ?`)
        .bind(...binds, pageSize, offset).all();

      // Distinct villages/cemeteries list from stats cache
      const statsRow = await db.prepare('SELECT value_json FROM portal_stats WHERE key = ?').bind('filters').first();
      const filterLists = statsRow ? JSON.parse(statsRow.value_json) : {};

      return jsonResp({
        total: countRow ? countRow.cnt : 0,
        page,
        pageSize,
        items: rowsRes.results || [],
        villages: filterLists[path] || []
      });
    }

    // 4. GET /api/person/:id
    if (path.startsWith('person/')) {
      const id = decodeURIComponent(path.slice('person/'.length));
      const birth = await db.prepare('SELECT * FROM births WHERE id = ?').bind(id).first();
      if (!birth) return jsonResp({ error: 'Особу не знайдено' }, 404);

      const mIds = splitIds(birth.marriage_ids);
      const dIds = splitIds(birth.death_ids);
      const gIds = splitIds(birth.grave_ids);

      const marriages = mIds.length
        ? (await db.prepare(`SELECT * FROM marriages WHERE id IN (${mIds.map(() => '?').join(',')})`).bind(...mIds).all()).results
        : [];
      const deaths = dIds.length
        ? (await db.prepare(`SELECT * FROM deaths WHERE id IN (${dIds.map(() => '?').join(',')})`).bind(...dIds).all()).results
        : [];
      const graves = gIds.length
        ? (await db.prepare(`SELECT * FROM graves WHERE id IN (${gIds.map(() => '?').join(',')})`).bind(...gIds).all()).results
        : [];

      // Auto-discover siblings (indexed on village, surname, father_name, mother_name)
      let siblings = [];
      if (birth.village && birth.surname && birth.father_name && birth.mother_name) {
        const sibRes = await db.prepare(`
          SELECT id, name, surname, birth_date, year, house, book, scan_url
          FROM births
          WHERE village = ? AND surname = ? AND father_name = ? AND mother_name = ? AND id != ?
          ORDER BY year ASC LIMIT 15
        `).bind(birth.village, birth.surname, birth.father_name, birth.mother_name, birth.id).all();
        siblings = sibRes.results || [];
      }

      // Auto-discover children via first marriage
      let children = [];
      if (marriages.length) {
        const m0 = marriages[0];
        const isGroom = String(m0.groom_birth_id) === String(birth.id);
        const fName = isGroom ? birth.name : m0.groom_name;
        const mMaiden = isGroom ? m0.bride_surname : birth.surname;
        if (fName && mMaiden) {
          const chRes = await db.prepare(`
            SELECT id, name, surname, birth_date, year, village, house, book, page, scan_url
            FROM births
            WHERE father_name = ? AND mother_maiden = ?
            ORDER BY year ASC LIMIT 15
          `).bind(fName, mMaiden).all();
          children = chRes.results || [];
        }
      }

      return jsonResp({ birth, marriages, deaths, graves, siblings, children });
    }

    // 5. GET /api/marriage/:id | /api/death/:id | /api/grave/:rowId
    if (path.startsWith('marriage/')) {
      const id = decodeURIComponent(path.slice('marriage/'.length));
      const row = await db.prepare('SELECT * FROM marriages WHERE id = ?').bind(id).first();
      return row ? jsonResp(row) : jsonResp({ error: 'Not found' }, 404);
    }
    if (path.startsWith('death/')) {
      const id = decodeURIComponent(path.slice('death/'.length));
      const row = await db.prepare('SELECT * FROM deaths WHERE id = ?').bind(id).first();
      return row ? jsonResp(row) : jsonResp({ error: 'Not found' }, 404);
    }
    if (path.startsWith('grave/')) {
      const id = decodeURIComponent(path.slice('grave/'.length));
      const row = await db.prepare('SELECT * FROM graves WHERE row_id = ? OR id = ? LIMIT 1').bind(id, id).first();
      return row ? jsonResp(row) : jsonResp({ error: 'Not found' }, 404);
    }

    return jsonResp({ error: 'Unknown API route' }, 404);
  } catch (err) {
    return jsonResp({ error: err.message || String(err) }, 500);
  }
}
